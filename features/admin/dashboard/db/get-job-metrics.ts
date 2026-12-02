// features/admin/dashboard/db/get-job-metrics.ts
// The job numbers for the Job Orders front panel.

import { and, count, eq, gte, inArray, notInArray, sql } from "drizzle-orm"

import { db } from "@/db"
import { JobOrderProcessingTable, JobOrdersTable } from "@/db/schemaDB"

const DAY = 24 * 60 * 60 * 1000

export async function getJobMetrics() {
    const since7 = new Date(Date.now() - 7 * DAY)

    // Jobs by status. The total includes every job, closed and cancelled too.
    const jobRows = await db
        .select({ status: JobOrdersTable.status, total: count() })
        .from(JobOrdersTable)
        .groupBy(JobOrdersTable.status)
    const jobs: Record<string, number> = Object.fromEntries(jobRows.map((row) => [row.status, row.total]))
    const totalJobs = jobRows.reduce((sum, row) => sum + row.total, 0)

    // An order is open while at least one of its jobs is not closed or cancelled
    const [open] = await db
        .select({ total: sql<number>`count(distinct ${JobOrdersTable.list_id})`.mapWith(Number) })
        .from(JobOrdersTable)
        .where(notInArray(JobOrdersTable.status, ["completed", "cancelled"]))

    const [closed7] = await db
        .select({ total: count() })
        .from(JobOrdersTable)
        .where(and(eq(JobOrdersTable.status, "completed"), gte(JobOrdersTable.completed_at, since7)))

    // Items that need attention
    const heldRows = await db
        .select({ status: JobOrderProcessingTable.status, total: count() })
        .from(JobOrderProcessingTable)
        .where(inArray(JobOrderProcessingTable.status, ["on_hold", "reprint"]))
        .groupBy(JobOrderProcessingTable.status)
    const held: Record<string, number> = Object.fromEntries(heldRows.map((row) => [row.status, row.total]))

    return {
        totalJobs,
        openOrders: open?.total ?? 0,
        waiting: jobs.new ?? 0,
        inProduction: jobs.in_production ?? 0,
        ready: jobs.ready ?? 0,
        closedLast7: closed7?.total ?? 0,
        onHold: held.on_hold ?? 0,
        reprint: held.reprint ?? 0,
    }
}
