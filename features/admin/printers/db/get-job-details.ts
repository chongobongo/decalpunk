// features/admin/printers/db/get-job-details.ts
// One order (a job list) with its jobs, the items in each job, and where each item is in printing.

import { asc, eq, inArray, sql } from "drizzle-orm"

import { db } from "@/db"
import {
    CustomStickersTable,
    JobOrderListTable,
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
    UsersTable,
} from "@/db/schemaDB"

export type JobDetails = NonNullable<Awaited<ReturnType<typeof getJobDetails>>>

export async function getJobDetails(listId: string) {
    const [list] = await db
        .select({ id: JobOrderListTable.id, title: JobOrderListTable.job_title })
        .from(JobOrderListTable)
        .where(eq(JobOrderListTable.id, listId))
    if (!list) return null

    const jobs = await db
        .select({
            id: JobOrdersTable.id,
            title: JobOrdersTable.job_title,
            productType: JobOrdersTable.product_type,
            status: JobOrdersTable.status,
            createdAt: JobOrdersTable.created_at,
        })
        .from(JobOrdersTable)
        .where(eq(JobOrdersTable.list_id, listId))
        .orderBy(asc(JobOrdersTable.created_at))
    const jobIds = jobs.map((job) => job.id)

    const stickers =
        jobIds.length === 0
            ? []
            : await db
                  .select({
                      id: CustomStickersTable.id,
                      jobOrderId: CustomStickersTable.job_order_id,
                      product: CustomStickersTable.product,
                      shape: CustomStickersTable.shape,
                      material: CustomStickersTable.material,
                      finish: CustomStickersTable.finish,
                      size: CustomStickersTable.size,
                      quantity: CustomStickersTable.quantity,
                      img: CustomStickersTable.img,
                  })
                  .from(CustomStickersTable)
                  .where(inArray(CustomStickersTable.job_order_id, jobIds))
                  .orderBy(asc(CustomStickersTable.created_at))

    // Where each item is in printing. Items never sent to processing have no row.
    const processing =
        stickers.length === 0
            ? []
            : await db
                  .select({
                      itemId: JobOrderProcessingTable.custom_sticker_id,
                      stage: JobOrderProcessingTable.status,
                      spares: JobOrderProcessingTable.spare_count,
                      dpi: JobOrderProcessingTable.effective_dpi,
                  })
                  .from(JobOrderProcessingTable)
                  .where(
                      inArray(
                          JobOrderProcessingTable.custom_sticker_id,
                          stickers.map((s) => s.id),
                      ),
                  )
    const processingByItem = new Map(processing.map((p) => [p.itemId, p]))

    // The customer order, when the job came from one
    const [link] =
        jobIds.length === 0
            ? []
            : await db
                  .select({
                      number: OrdersTable.order_number,
                      customer: sql<string>`coalesce(${OrdersTable.customer_name}, ${UsersTable.name}, 'Customer')`,
                  })
                  .from(OrderItemsTable)
                  .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
                  .leftJoin(UsersTable, eq(OrdersTable.user_id, UsersTable.id))
                  .where(inArray(OrderItemsTable.job_order_id, jobIds))
                  .limit(1)

    return {
        list,
        order: link ?? null,
        jobs: jobs.map((job) => ({
            ...job,
            items: stickers
                .filter((sticker) => sticker.jobOrderId === job.id)
                .map((sticker) => {
                    const p = processingByItem.get(sticker.id)
                    return {
                        id: sticker.id,
                        product: sticker.product,
                        shape: sticker.shape,
                        material: sticker.material,
                        finish: sticker.finish,
                        size: sticker.size,
                        quantity: sticker.quantity,
                        img: sticker.img,
                        stage: p?.stage ?? null,
                        spares: p?.spares ?? 0,
                        dpi: p?.dpi ?? null,
                    }
                }),
        })),
    }
}
