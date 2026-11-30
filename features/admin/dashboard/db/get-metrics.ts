// features/admin/dashboard/db/get-metrics.ts
// The numbers on the admin front page: job counts, recently closed jobs, and sales.

import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm"

import { db } from "@/db"
import {
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
} from "@/db/schemaDB"

// Sales count orders that were paid for. Pending, cancelled and refunded orders are left out.
const SALES_STATUSES = ["paid", "in_production", "shipped", "completed"] as const

const DAY = 24 * 60 * 60 * 1000

type Sales = { orders: number; cents: number }

async function salesSince(since?: Date): Promise<Sales> {
    const paid = inArray(OrdersTable.status, [...SALES_STATUSES])
    const [row] = await db
        .select({
            orders: count(),
            cents: sql<string>`coalesce(sum(${OrdersTable.total_cents}), 0)`,
        })
        .from(OrdersTable)
        .where(since ? and(paid, gte(OrdersTable.paid_at, since)) : paid)

    return { orders: row?.orders ?? 0, cents: Number(row?.cents ?? 0) }
}

async function closedSince(since: Date) {
    const [row] = await db
        .select({ total: count() })
        .from(JobOrdersTable)
        .where(and(eq(JobOrdersTable.status, "completed"), gte(JobOrdersTable.completed_at, since)))
    return row?.total ?? 0
}

export type AdminMetrics = Awaited<ReturnType<typeof getAdminMetrics>>

export async function getAdminMetrics() {
    const now = Date.now()
    const since7 = new Date(now - 7 * DAY)
    const since30 = new Date(now - 30 * DAY)

    // Jobs by status
    const jobRows = await db
        .select({ status: JobOrdersTable.status, total: count() })
        .from(JobOrdersTable)
        .groupBy(JobOrdersTable.status)
    const jobs: Record<string, number> = Object.fromEntries(jobRows.map((r) => [r.status, r.total]))

    // Items that need attention
    const heldRows = await db
        .select({ status: JobOrderProcessingTable.status, total: count() })
        .from(JobOrderProcessingTable)
        .where(inArray(JobOrderProcessingTable.status, ["on_hold", "reprint"]))
        .groupBy(JobOrderProcessingTable.status)
    const held: Record<string, number> = Object.fromEntries(heldRows.map((r) => [r.status, r.total]))

    const [closed7, closed30, salesAll, sales30, sales7] = await Promise.all([
        closedSince(since7),
        closedSince(since30),
        salesSince(),
        salesSince(since30),
        salesSince(since7),
    ])

    // The last few closed jobs
    const recentJobs = await db
        .select({
            id: JobOrdersTable.id,
            listId: JobOrdersTable.list_id,
            title: JobOrdersTable.job_title,
            completedAt: JobOrdersTable.completed_at,
            method: JobOrdersTable.fulfillment_method,
        })
        .from(JobOrdersTable)
        .where(eq(JobOrdersTable.status, "completed"))
        .orderBy(desc(JobOrdersTable.completed_at))
        .limit(5)

    // Customer order number for each, when the job came from checkout
    const links =
        recentJobs.length === 0
            ? []
            : await db
                  .select({
                      jobOrderId: OrderItemsTable.job_order_id,
                      orderNumber: OrdersTable.order_number,
                  })
                  .from(OrderItemsTable)
                  .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
                  .where(
                      inArray(
                          OrderItemsTable.job_order_id,
                          recentJobs.map((job) => job.id),
                      ),
                  )
    const orderNumberByJob = new Map<string, number>()
    for (const link of links) {
        if (link.jobOrderId != null) orderNumberByJob.set(link.jobOrderId, link.orderNumber)
    }

    return {
        jobs: {
            waiting: jobs.new ?? 0,
            inProduction: jobs.in_production ?? 0,
            ready: jobs.ready ?? 0,
            closed: jobs.completed ?? 0,
        },
        closed: { last7: closed7, last30: closed30 },
        attention: { onHold: held.on_hold ?? 0, reprint: held.reprint ?? 0 },
        sales: { all: salesAll, last30: sales30, last7: sales7 },
        recent: recentJobs.map((job) => ({
            ...job,
            orderNumber: orderNumberByJob.get(job.id) ?? null,
        })),
    }
}
