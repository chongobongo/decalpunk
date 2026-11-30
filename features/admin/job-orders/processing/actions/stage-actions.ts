// features/admin/job-orders/processing/actions/stage-actions.ts
// Moves one item through the print stages: queued > printing > printed > finishing > qc > done.
// Every move locks the row and checks the current stage first, so a double click can't skip a stage.
"use server"

import { count, desc, eq, and } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import {
    CustomStickersTable,
    JobOrderEventsTable,
    JobOrderProcessingTable,
    JobOrdersTable,
} from "@/db/schemaDB"
import {
    ADMIN_ONLY,
    STAGE_LABEL,
    fail,
    isUuid,
    lockItem,
    logEvent,
    ok,
    refreshJobCaches,
    requireAdmin,
    syncOrderStatus,
    type ActionResult,
    type ProcessingStatus,
} from "../db/job-helpers"

const NEXT_STAGE: Partial<Record<ProcessingStatus, ProcessingStatus>> = {
    queued: "printing",
    printing: "printed",
    printed: "finishing",
    finishing: "qc",
}

const HOLDABLE: readonly ProcessingStatus[] = ["queued", "printing", "printed", "finishing", "qc"]

const reasonSchema = z
    .string()
    .trim()
    .min(3, "Please give a short reason.")
    .max(300, "Keep the reason under 300 characters.")

const producedSchema = z
    .number({ error: "Enter how many were produced." })
    .int("Enter a whole number.")
    .min(1, "Enter how many were produced.")
    .max(1_000_000, "That number is too large.")

const NOT_STARTED = "This item hasn't been sent to processing yet."

// Next stage in line
export async function advanceStageAction(itemId: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)

        const to = NEXT_STAGE[row.status]
        if (!to) return fail(`Nothing to advance from "${STAGE_LABEL[row.status]}".`)

        await tx
            .update(JobOrderProcessingTable)
            .set({
                status: to,
                ...(to === "printing" ? { started_at: row.started_at ?? new Date() } : {}),
                ...(to === "printed" ? { printed_at: new Date() } : {}),
            })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "stage",
            from: row.status,
            to,
        })
        jobOrderId = row.job_order_id
        return ok(`Moved to ${STAGE_LABEL[to]}.`)
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}

// QC passed: record how many were actually made. When every item in the job is done, the job becomes ready.
export async function passQcAction(itemId: string, quantityProduced: number): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    const produced = producedSchema.safeParse(quantityProduced)
    if (!produced.success) return fail(produced.error.issues[0]?.message ?? "Enter how many were produced.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)
        if (row.status !== "qc") return fail(`This item is at "${STAGE_LABEL[row.status]}", not in quality check.`)

        const now = new Date()
        await tx
            .update(JobOrderProcessingTable)
            .set({
                status: "done",
                completed_at: now,
                qc_passed_at: now,
                qc_passed_by: userId,
                quantity_produced: produced.data,
                hold_reason: null,
            })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "qc_pass",
            from: "qc",
            to: "done",
            note: `${produced.data} produced`,
        })

        // Is every item in this job done?
        const [countRow] = await tx
            .select({ total: count() })
            .from(CustomStickersTable)
            .where(eq(CustomStickersTable.job_order_id, row.job_order_id))
        const total = countRow?.total ?? 0

        const processing = await tx
            .select({ status: JobOrderProcessingTable.status })
            .from(JobOrderProcessingTable)
            .where(eq(JobOrderProcessingTable.job_order_id, row.job_order_id))

        const allDone = total > 0 && processing.length === total && processing.every((p) => p.status === "done")

        if (allDone) {
            const moved = await tx
                .update(JobOrdersTable)
                .set({ status: "ready" })
                .where(eq(JobOrdersTable.id, row.job_order_id))
                .returning({ id: JobOrdersTable.id })
            if (moved.length > 0) {
                await logEvent(tx, {
                    jobOrderId: row.job_order_id,
                    actorId: userId,
                    type: "job_ready",
                    from: "in_production",
                    to: "ready",
                })
            }
            await syncOrderStatus(tx, row.job_order_id)
        }

        jobOrderId = row.job_order_id
        return ok(allDone ? "Passed QC. Every item is done, so the job is ready to close." : "Passed QC.")
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}

// QC failed: send it back to be printed again
export async function failQcAction(itemId: string, reason: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    const why = reasonSchema.safeParse(reason)
    if (!why.success) return fail(why.error.issues[0]?.message ?? "Please give a short reason.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)
        if (row.status !== "qc") return fail(`This item is at "${STAGE_LABEL[row.status]}", not in quality check.`)

        await tx
            .update(JobOrderProcessingTable)
            .set({ status: "reprint", reprint_count: row.reprint_count + 1, hold_reason: why.data })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "qc_fail",
            from: "qc",
            to: "reprint",
            note: why.data,
        })
        jobOrderId = row.job_order_id
        return ok("Sent back for a reprint.")
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}

// Reprint: start printing again
export async function restartPrintAction(itemId: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)
        if (row.status !== "reprint") return fail(`This item is at "${STAGE_LABEL[row.status]}", not waiting for a reprint.`)

        await tx
            .update(JobOrderProcessingTable)
            .set({ status: "printing", hold_reason: null })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "stage",
            from: "reprint",
            to: "printing",
        })
        jobOrderId = row.job_order_id
        return ok("Printing again.")
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}

// Put an item on hold, with a reason
export async function holdItemAction(itemId: string, reason: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    const why = reasonSchema.safeParse(reason)
    if (!why.success) return fail(why.error.issues[0]?.message ?? "Please give a short reason.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)
        if (!HOLDABLE.includes(row.status)) return fail(`An item at "${STAGE_LABEL[row.status]}" can't be put on hold.`)

        await tx
            .update(JobOrderProcessingTable)
            .set({ status: "on_hold", hold_reason: why.data })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "hold",
            from: row.status,
            to: "on_hold",
            note: why.data,
        })
        jobOrderId = row.job_order_id
        return ok("Put on hold.")
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}

// Take an item off hold, back to the stage it was at
export async function resumeItemAction(itemId: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(itemId)) return fail("Item not found.")

    let jobOrderId = ""
    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const row = await lockItem(tx, itemId)
        if (!row) return fail(NOT_STARTED)
        if (row.status !== "on_hold") return fail("This item isn't on hold.")

        // The stage it was at is saved on the hold event
        const [held] = await tx
            .select({ from: JobOrderEventsTable.from_status })
            .from(JobOrderEventsTable)
            .where(and(eq(JobOrderEventsTable.processing_id, row.id), eq(JobOrderEventsTable.event_type, "hold")))
            .orderBy(desc(JobOrderEventsTable.created_at))
            .limit(1)

        const back = HOLDABLE.find((s) => s === held?.from) ?? "queued"

        await tx
            .update(JobOrderProcessingTable)
            .set({ status: back, hold_reason: null })
            .where(eq(JobOrderProcessingTable.id, row.id))

        await logEvent(tx, {
            jobOrderId: row.job_order_id,
            processingId: row.id,
            actorId: userId,
            type: "resume",
            from: "on_hold",
            to: back,
        })
        jobOrderId = row.job_order_id
        return ok(`Resumed at ${STAGE_LABEL[back]}.`)
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}
