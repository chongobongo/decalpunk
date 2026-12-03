// features/admin/job-orders/processing/actions/close-job-actions.ts
// Closes a finished job (ship or pickup), and reopens one that was closed by mistake.
"use server"

import { count, eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import {
    CustomStickersTable,
    JobOrderProcessingTable,
    JobOrdersTable,
    UsersTable,
} from "@/db/schemaDB"
import { sendJobClosedEmail } from "../email/job-closed-email"
import { isCompleteAddress } from "@/features/admin/job-orders/shipping/shipping-address"
import {
    ADMIN_ONLY,
    PAID_STATUSES,
    fail,
    getLinkedOrder,
    isUuid,
    logEvent,
    ok,
    refreshJobCaches,
    requireAdmin,
    syncOrderStatus,
    type ActionResult,
} from "../db/job-helpers"

const notesSchema = z.string().trim().max(500, "Keep notes under 500 characters.").optional()

const closeSchema = z.discriminatedUnion("method", [
    z.object({
        method: z.literal("ship"),
        carrier: z.string().trim().min(2, "Enter the carrier.").max(60, "Carrier name is too long."),
        trackingNumber: z.string().trim().min(4, "Enter the tracking number.").max(80, "Tracking number is too long."),
        notes: notesSchema,
        // Needed only when the job has no shipping address on file
        addressBypassReason: z.string().trim().max(300, "Keep the reason under 300 characters.").optional(),
        notifyCustomer: z.boolean(),
    }),
    z.object({
        method: z.literal("pickup"),
        pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the pickup date."),
        notes: notesSchema,
        notifyCustomer: z.boolean(),
    }),
])

type CloseInput = z.infer<typeof closeSchema>

type Linked = {
    orderNumber: number
    customerId: string | null
    contactName: string | null
    contactEmail: string | null
}
type TxOutcome = { result: ActionResult; linked: Linked | null; jobTitle: string }

const stop = (message: string): TxOutcome => ({ result: fail(message), linked: null, jobTitle: "" })

export async function closeJobAction(jobOrderId: string, input: unknown): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(jobOrderId)) return fail("Job not found.")

    const parsed = closeSchema.safeParse(input)
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form and try again.")
    const data = parsed.data

    const outcome = await db.transaction(async (tx): Promise<TxOutcome> => {
        const [job] = await tx
            .select()
            .from(JobOrdersTable)
            .where(eq(JobOrdersTable.id, jobOrderId))
            .for("update")
        if (!job) return stop("Job not found.")
        if (job.status === "completed") return stop("This job is already closed.")
        if (job.status !== "ready") return stop("Only a job whose items have all passed QC can be closed.")

        // Every item must have been processed, and be done
        const [countRow] = await tx
            .select({ total: count() })
            .from(CustomStickersTable)
            .where(eq(CustomStickersTable.job_order_id, job.id))
        const total = countRow?.total ?? 0

        const processing = await tx
            .select({
                status: JobOrderProcessingTable.status,
                produced: JobOrderProcessingTable.quantity_produced,
            })
            .from(JobOrderProcessingTable)
            .where(eq(JobOrderProcessingTable.job_order_id, job.id))

        if (total === 0 || processing.length !== total) return stop("Some items were never sent to processing.")
        if (!processing.every((p) => p.status === "done")) return stop("Every item must pass QC before the job can close.")
        if (processing.some((p) => p.produced == null)) return stop("Enter the quantity produced for every item.")

        // A job that came from checkout must belong to a paid order
        const order = await getLinkedOrder(tx, job.id)
        if (order && !PAID_STATUSES.includes(order.status)) {
            return stop(`Order #${order.order_number} is ${order.status}, not paid. A job can only close once its order is paid.`)
        }

        // A job that ships needs an address, or a reason it is being closed without one
        let noAddressReason: string | null = null
        if (data.method === "ship") {
            const hasAddress =
                order != null &&
                isCompleteAddress({
                    line1: order.shipping_line1,
                    city: order.shipping_city,
                    state: order.shipping_state,
                    postalCode: order.shipping_postal_code,
                })
            if (!hasAddress) {
                const reason = data.addressBypassReason ?? ""
                if (reason.length < 3) {
                    return stop("This job has no shipping address. Add one, or close it anyway with a reason.")
                }
                noAddressReason = reason
            }
        }

        const closeNote =
            data.method === "ship"
                ? `Shipped via ${data.carrier}, tracking ${data.trackingNumber}`
                : `Pickup on ${data.pickupDate}`
        const savedNotes = [data.notes, noAddressReason ? `Closed without a shipping address: ${noAddressReason}` : null]
            .filter(Boolean)
            .join("\n")

        const now = new Date()
        await tx
            .update(JobOrdersTable)
            .set({
                status: "completed",
                completed_at: now,
                completed_by: userId,
                fulfillment_method: data.method,
                carrier: data.method === "ship" ? data.carrier : null,
                tracking_number: data.method === "ship" ? data.trackingNumber : null,
                shipped_at: data.method === "ship" ? now : null,
                pickup_date: data.method === "pickup" ? data.pickupDate : null,
                close_notes: savedNotes === "" ? null : savedNotes,
            })
            .where(eq(JobOrdersTable.id, job.id))

        await logEvent(tx, {
            jobOrderId: job.id,
            actorId: userId,
            type: "job_closed",
            from: "ready",
            to: "completed",
            note: noAddressReason ? `${closeNote}. No shipping address: ${noAddressReason}` : closeNote,
        })

        await syncOrderStatus(tx, job.id)

        return {
            result: ok("Job closed."),
            linked: order
                ? {
                      orderNumber: order.order_number,
                      customerId: order.user_id,
                      contactName: order.customer_name,
                      contactEmail: order.customer_email,
                  }
                : null,
            jobTitle: job.job_title ?? "Your order",
        }
    })

    if (outcome.result.error) return outcome.result
    await refreshJobCaches(jobOrderId)

    // The email is best effort: a mail problem must never undo the close
    if (data.notifyCustomer && outcome.linked) {
        const sent = await emailCustomer({
            customerId: outcome.linked.customerId,
            contactName: outcome.linked.contactName,
            contactEmail: outcome.linked.contactEmail,
            orderNumber: outcome.linked.orderNumber,
            jobOrderId,
            jobTitle: outcome.jobTitle,
            data,
        })
        return ok(sent ? "Job closed and the customer was emailed." : "Job closed, but the customer email could not be sent.")
    }

    return ok("Job closed.")
}

async function emailCustomer(args: {
    customerId: string | null
    contactName: string | null
    contactEmail: string | null
    orderNumber: number
    jobOrderId: string
    jobTitle: string
    data: CloseInput
}) {
    try {
        // The order's own contact details come first (a walk-in has no account), then the account
        let to = args.contactEmail
        let name = args.contactName
        if (!to && args.customerId) {
            const [customer] = await db
                .select({ email: UsersTable.email, name: UsersTable.name })
                .from(UsersTable)
                .where(eq(UsersTable.id, args.customerId))
            to = customer?.email ?? null
            name = name ?? customer?.name ?? null
        }
        if (!to) return false

        const items = await db
            .select({
                product: JobOrderProcessingTable.product,
                shape: JobOrderProcessingTable.shape,
                size: JobOrderProcessingTable.size_label,
                produced: JobOrderProcessingTable.quantity_produced,
            })
            .from(JobOrderProcessingTable)
            .where(eq(JobOrderProcessingTable.job_order_id, args.jobOrderId))

        const result = await sendJobClosedEmail({
            to,
            customerName: name ?? "Customer",
            orderNumber: args.orderNumber,
            jobTitle: args.jobTitle,
            method: args.data.method,
            carrier: args.data.method === "ship" ? args.data.carrier : null,
            trackingNumber: args.data.method === "ship" ? args.data.trackingNumber : null,
            pickupDate: args.data.method === "pickup" ? args.data.pickupDate : null,
            items,
        })
        return result.sent
    } catch (error) {
        console.error("Close-out email failed:", error)
        return false
    }
}

// Undo a close, with a reason that goes on the job's history
export async function reopenJobAction(jobOrderId: string, reason: string): Promise<ActionResult> {
    const userId = await requireAdmin()
    if (!userId) return fail(ADMIN_ONLY)
    if (!isUuid(jobOrderId)) return fail("Job not found.")

    const why = z.string().trim().min(3, "Please give a short reason.").max(300, "Keep the reason under 300 characters.").safeParse(reason)
    if (!why.success) return fail(why.error.issues[0]?.message ?? "Please give a short reason.")

    const result = await db.transaction(async (tx): Promise<ActionResult> => {
        const [job] = await tx
            .select()
            .from(JobOrdersTable)
            .where(eq(JobOrdersTable.id, jobOrderId))
            .for("update")
        if (!job) return fail("Job not found.")
        if (job.status !== "completed") return fail("Only a closed job can be reopened.")

        await tx
            .update(JobOrdersTable)
            .set({
                status: "ready",
                completed_at: null,
                completed_by: null,
                fulfillment_method: null,
                carrier: null,
                tracking_number: null,
                shipped_at: null,
                pickup_date: null,
                close_notes: null,
            })
            .where(eq(JobOrdersTable.id, job.id))

        await logEvent(tx, {
            jobOrderId: job.id,
            actorId: userId,
            type: "job_reopened",
            from: "completed",
            to: "ready",
            note: why.data,
        })

        await syncOrderStatus(tx, job.id)
        return ok("Job reopened.")
    })

    if (!result.error) await refreshJobCaches(jobOrderId)
    return result
}
