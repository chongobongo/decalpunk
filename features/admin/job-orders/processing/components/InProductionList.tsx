// features/admin/job-orders/processing/components/InProductionList.tsx
// The Processing tab: the same list as the Open tab, but only jobs that are in production.
// Shown by both /processing and /processing/<item id> pages in the orders panel.

import { desc, eq, inArray } from "drizzle-orm"
import { cacheTag } from "next/cache"

import { db } from "@/db"
import {
    JobOrderListTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
    UsersTable,
} from "@/db/schemaDB"
import { getJobOrderListTag } from "@/features/admin/job-orders/orders-list/db/cache/job-order-list-cache"
import {
    JobOrdersListTable,
    type JobOrderListItem,
} from "@/features/admin/job-orders/orders-list/components/JobOrdersListTable"

export async function InProductionList() {
    const jobOrders = await getInProductionJobOrders()

    return (
        <main className="w-full min-w-0 flex-1 p-4 sm:p-6">
            <JobOrdersListTable jobOrdersList={jobOrders} emptyMessage="No jobs are in production." />
        </main>
    )
}

// One row per order that has at least one job in production
async function getInProductionJobOrders(): Promise<JobOrderListItem[]> {
    "use cache"
    cacheTag(getJobOrderListTag())

    const jobs = await db
        .select({
            id: JobOrdersTable.id,
            list_id: JobOrdersTable.list_id,
            thumbnail_img: JobOrdersTable.thumbnail_img,
        })
        .from(JobOrdersTable)
        .where(eq(JobOrdersTable.status, "in_production"))

    const listIds = [...new Set(jobs.map((job) => job.list_id).filter((id): id is string => id != null))]
    if (listIds.length === 0) return []

    const lists = await db
        .select({
            id: JobOrderListTable.id,
            job_title: JobOrderListTable.job_title,
            customer: UsersTable.name,
            created_at: JobOrderListTable.created_at,
        })
        .from(JobOrderListTable)
        .leftJoin(UsersTable, eq(JobOrderListTable.user_id, UsersTable.id))
        .where(inArray(JobOrderListTable.id, listIds))
        .orderBy(desc(JobOrderListTable.created_at))

    // Customer order number for each job, when the job came from checkout
    const jobIds = jobs.map((job) => job.id)
    const links = await db
        .select({
            job_order_id: OrderItemsTable.job_order_id,
            order_number: OrdersTable.order_number,
                      customer_name: OrdersTable.customer_name,
        })
        .from(OrderItemsTable)
        .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
        .where(inArray(OrderItemsTable.job_order_id, jobIds))

    const orderNumberByJob = new Map<string, number>()
    const customerNameByJob = new Map<string, string>()
    for (const link of links) {
        if (link.job_order_id != null) {
            orderNumberByJob.set(link.job_order_id, link.order_number)
            if (link.customer_name) customerNameByJob.set(link.job_order_id, link.customer_name)
        }
    }

    const jobsByList = new Map<string, typeof jobs>()
    for (const job of jobs) {
        if (job.list_id == null) continue
        const group = jobsByList.get(job.list_id) ?? []
        group.push(job)
        jobsByList.set(job.list_id, group)
    }

    return lists.map((list) => {
        const listJobs = jobsByList.get(list.id) ?? []
        return {
            id: list.id,
            job_title: list.job_title,
            customer: listJobs.map((j) => customerNameByJob.get(j.id)).find((n) => n != null) ?? list.customer,
            created_at: list.created_at,
            item_count: listJobs.length,
            thumbnail: listJobs.find((job) => job.thumbnail_img)?.thumbnail_img ?? null,
            status: "in_production",
            order_number: listJobs.map((job) => orderNumberByJob.get(job.id)).find((n) => n != null) ?? null,
        }
    })
}
