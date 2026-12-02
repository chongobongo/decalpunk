// features/admin/printers/db/get-print-queue.ts
// The items still to be printed: waiting, being printed now, or sent back for a reprint.
// Once an item is printed it moves on to finishing and leaves the queue.

import { asc, desc, eq, inArray, sql } from "drizzle-orm"

import { db } from "@/db"
import {
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
} from "@/db/schemaDB"
import type { PrintQueueItem } from "@/features/admin/printers/components/PrintQueueTable"

export async function getPrintQueue(): Promise<PrintQueueItem[]> {
    const rows = await db
        .select({
            itemId: JobOrderProcessingTable.custom_sticker_id,
            jobOrderId: JobOrderProcessingTable.job_order_id,
            listId: JobOrdersTable.list_id,
            status: JobOrderProcessingTable.status,
            dueAt: JobOrderProcessingTable.due_at,
            product: JobOrderProcessingTable.product,
            shape: JobOrderProcessingTable.shape,
            material: JobOrderProcessingTable.material,
            finish: JobOrderProcessingTable.finish,
            size: JobOrderProcessingTable.size_label,
            quantity: JobOrderProcessingTable.quantity,
            spares: JobOrderProcessingTable.spare_count,
            thumbnail: JobOrderProcessingTable.artwork_url,
            dpi: JobOrderProcessingTable.effective_dpi,
            jobTitle: JobOrdersTable.job_title,
        })
        .from(JobOrderProcessingTable)
        .innerJoin(JobOrdersTable, eq(JobOrderProcessingTable.job_order_id, JobOrdersTable.id))
        .where(inArray(JobOrderProcessingTable.status, ["queued", "printing", "reprint"]))
        .orderBy(
            desc(JobOrderProcessingTable.priority),
            sql`${JobOrderProcessingTable.due_at} asc nulls last`,
            asc(JobOrderProcessingTable.queued_at),
        )

    // Customer order number for each job, when the job came from an order
    const jobIds = [...new Set(rows.map((row) => row.jobOrderId))]
    const links =
        jobIds.length === 0
            ? []
            : await db
                  .select({
                      job_order_id: OrderItemsTable.job_order_id,
                      order_number: OrdersTable.order_number,
                  })
                  .from(OrderItemsTable)
                  .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
                  .where(inArray(OrderItemsTable.job_order_id, jobIds))

    const orderNumberByJob = new Map<string, number>()
    for (const link of links) {
        if (link.job_order_id != null) orderNumberByJob.set(link.job_order_id, link.order_number)
    }

    return rows.map((row) => {
        const orderNumber = orderNumberByJob.get(row.jobOrderId)
        return {
            itemId: row.itemId,
            listId: row.listId,
            status: row.status,
            jobLabel: orderNumber != null ? `Job #${orderNumber}` : `Job: ${row.jobTitle ?? "Untitled"}`,
            summary: [row.product, row.shape, row.material, row.finish, row.size].filter(Boolean).join(" · "),
            quantity: row.quantity,
            spares: row.spares,
            thumbnail: row.thumbnail,
            dpi: row.dpi,
            dueAt: row.dueAt,
        }
    })
}
