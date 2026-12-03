// features/admin/job-orders/processing/db/job-helpers.ts
// Shared helpers for the processing and close-out actions.
// No "use server" here on purpose: these are plain helpers, not actions.

import { eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import {
    JobOrderEventsTable,
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
    processingStatusEnum,
} from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { updateJobOrderListCache } from "@/features/admin/job-orders/orders-list/db/cache/job-order-list-cache"

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export type ProcessingRow = typeof JobOrderProcessingTable.$inferSelect
export type ProcessingStatus = (typeof processingStatusEnum.enumValues)[number]
export type ActionResult = { error: boolean; message: string }

export const ok = (message: string): ActionResult => ({ error: false, message })
export const fail = (message: string): ActionResult => ({ error: true, message })

export const ADMIN_ONLY = "Only an admin can do this."

export const STAGE_LABEL: Record<ProcessingStatus, string> = {
    queued: "Queued",
    printing: "Printing",
    printed: "Printed",
    finishing: "Finishing",
    qc: "Quality check",
    done: "Done",
    on_hold: "On hold",
    reprint: "Reprint",
}

// An order in one of these states has been accepted for production: paid, or an admin order (open) to be paid later
export const PAID_STATUSES: readonly string[] = ["paid", "open", "in_production", "shipped", "completed"]

export const isUuid = (value: string) => z.string().uuid().safeParse(value).success

// Only admins for now. When workers get access, change this one function.
export async function requireAdmin(): Promise<string | null> {
    const user = await getCurrentUser({ allData: true })
    if (user.userId == null || user.role !== "admin") return null
    return user.userId
}

// Lock the processing row (the id in the URL is the sticker item id) so two clicks can't collide
export async function lockItem(tx: Tx, itemId: string) {
    const [row] = await tx
        .select()
        .from(JobOrderProcessingTable)
        .where(eq(JobOrderProcessingTable.custom_sticker_id, itemId))
        .for("update")
    return row ?? null
}

export async function logEvent(
    tx: Tx,
    event: {
        jobOrderId: string
        processingId?: string | null
        actorId: string
        type: string
        from?: string | null
        to?: string | null
        note?: string | null
    },
) {
    await tx.insert(JobOrderEventsTable).values({
        job_order_id: event.jobOrderId,
        processing_id: event.processingId ?? null,
        actor_id: event.actorId,
        event_type: event.type,
        from_status: event.from ?? null,
        to_status: event.to ?? null,
        note: event.note ?? null,
    })
}

// Refresh the cached job lists so the Open list and edit pages show the change
export async function refreshJobCaches(jobOrderId: string) {
    const [job] = await db
        .select({ list_id: JobOrdersTable.list_id })
        .from(JobOrdersTable)
        .where(eq(JobOrdersTable.id, jobOrderId))
    if (job?.list_id != null) updateJobOrderListCache(job.list_id)
}

// The customer order a job came from, if it came from checkout (admin-created jobs have none)
export async function getLinkedOrder(tx: Tx, jobOrderId: string) {
    const [row] = await tx
        .select({
            id: OrdersTable.id,
            status: OrdersTable.status,
            user_id: OrdersTable.user_id,
            order_number: OrdersTable.order_number,
            payment_status: OrdersTable.payment_status,
            due_date: OrdersTable.due_date,
            customer_name: OrdersTable.customer_name,
            customer_email: OrdersTable.customer_email,
            shipping_line1: OrdersTable.shipping_line1,
            shipping_city: OrdersTable.shipping_city,
            shipping_state: OrdersTable.shipping_state,
            shipping_postal_code: OrdersTable.shipping_postal_code,
        })
        .from(OrderItemsTable)
        .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
        .where(eq(OrderItemsTable.job_order_id, jobOrderId))
        .limit(1)
    return row ?? null
}

type OrderStatus = (typeof OrdersTable.$inferSelect)["status"]

// Keep the customer order's status in step with its jobs:
// paid -> in_production once any job starts, completed once every job is closed.
export async function syncOrderStatus(tx: Tx, jobOrderId: string) {
    const order = await getLinkedOrder(tx, jobOrderId)
    if (!order || !PAID_STATUSES.includes(order.status)) return

    const jobs = await tx
        .select({ status: JobOrdersTable.status })
        .from(OrderItemsTable)
        .innerJoin(JobOrdersTable, eq(OrderItemsTable.job_order_id, JobOrdersTable.id))
        .where(eq(OrderItemsTable.order_id, order.id))
    if (jobs.length === 0) return

    const statuses = jobs.map((j) => j.status)
    const finished =
        statuses.every((s) => s === "completed" || s === "cancelled") &&
        statuses.some((s) => s === "completed")
    const started = statuses.some((s) => s === "in_production" || s === "ready" || s === "completed")

    // An order that has not started stays where it was: paid, or open for an admin order
    const waiting: OrderStatus = order.status === "open" ? "open" : "paid"
    const next: OrderStatus = finished ? "completed" : started ? "in_production" : waiting
    if (next !== order.status) {
        await tx.update(OrdersTable).set({ status: next }).where(eq(OrdersTable.id, order.id))
    }
}
