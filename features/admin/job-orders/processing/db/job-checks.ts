// features/admin/job-orders/processing/db/job-checks.ts
// Everything the processing page needs to show a job and decide whether it can be closed.
// closeJobAction runs the same checks again on the server, so this is for display only.

import { asc, eq, sql } from "drizzle-orm"

import { db } from "@/db"
import {
    CustomStickersTable,
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
    UsersTable,
} from "@/db/schemaDB"
import { PAID_STATUSES } from "./job-helpers"
import { addressLines, isCompleteAddress, type ShipTo } from "@/features/admin/job-orders/shipping/shipping-address"

export type JobContext = {
    job: {
        id: string
        title: string | null
        status: string
        completedAt: Date | null
        method: string | null
        carrier: string | null
        trackingNumber: string | null
        pickupDate: string | null
        closeNotes: string | null
    }
    order: {
        number: number
        status: string
        customer: string
        email: string
        paymentStatus: string
        dueDate: string | null
        addressLines: string[] | null // the ship-to address, or null when there is none on file
        fulfillment: "ship" | "pickup" | null // how the order leaves the shop, when it was chosen
    } | null
    items: {
        id: string
        summary: string
        quantity: string | null
        img: string | null
        stage: string | null // null: this item was never sent to processing
        produced: number | null
    }[]
    checks: {
        allSent: boolean
        allDone: boolean
        producedEntered: boolean
        orderPaid: boolean
    }
    doneCount: number
    blockedReason: string | null
}

export async function getJobCloseContext(jobOrderId: string): Promise<JobContext | null> {
    const [job] = await db.select().from(JobOrdersTable).where(eq(JobOrdersTable.id, jobOrderId))
    if (!job) return null

    const stickers = await db
        .select({
            id: CustomStickersTable.id,
            shape: CustomStickersTable.shape,
            material: CustomStickersTable.material,
            finish: CustomStickersTable.finish,
            size: CustomStickersTable.size,
            quantity: CustomStickersTable.quantity,
            img: CustomStickersTable.img,
        })
        .from(CustomStickersTable)
        .where(eq(CustomStickersTable.job_order_id, jobOrderId))
        .orderBy(asc(CustomStickersTable.created_at))

    const processing = await db
        .select({
            itemId: JobOrderProcessingTable.custom_sticker_id,
            status: JobOrderProcessingTable.status,
            produced: JobOrderProcessingTable.quantity_produced,
        })
        .from(JobOrderProcessingTable)
        .where(eq(JobOrderProcessingTable.job_order_id, jobOrderId))
    const processingByItem = new Map(processing.map((p) => [p.itemId, p]))

    // The customer order this job came from, if it came from checkout
    const [link] = await db
        .select({
            number: OrdersTable.order_number,
            status: OrdersTable.status,
            // The order's own contact details first (walk-ins have no account), then the account
            customer: sql<string>`coalesce(${OrdersTable.customer_name}, ${UsersTable.name}, 'Customer')`,
            email: sql<string>`coalesce(${OrdersTable.customer_email}, ${UsersTable.email}, '')`,
            paymentStatus: OrdersTable.payment_status,
            dueDate: OrdersTable.due_date,
            shipName: OrdersTable.shipping_name,
            shipLine1: OrdersTable.shipping_line1,
            shipLine2: OrdersTable.shipping_line2,
            shipCity: OrdersTable.shipping_city,
            shipState: OrdersTable.shipping_state,
            shipZip: OrdersTable.shipping_postal_code,
            shipCountry: OrdersTable.shipping_country,
            fulfillment: OrdersTable.fulfillment_method,
        })
        .from(OrderItemsTable)
        .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
        .leftJoin(UsersTable, eq(OrdersTable.user_id, UsersTable.id))
        .where(eq(OrderItemsTable.job_order_id, jobOrderId))
        .limit(1)

    const items = stickers.map((sticker) => {
        const p = processingByItem.get(sticker.id)
        return {
            id: sticker.id,
            summary: [sticker.shape, sticker.material, sticker.finish, sticker.size].filter(Boolean).join(" · ") || "Sticker",
            quantity: sticker.quantity,
            img: sticker.img,
            stage: p?.status ?? null,
            produced: p?.produced ?? null,
        }
    })

    const orderPaid = link ? PAID_STATUSES.includes(link.status) : true

    const order = link
        ? {
              number: link.number,
              status: link.status,
              customer: link.customer,
              email: link.email,
              paymentStatus: link.paymentStatus,
              dueDate: link.dueDate,
              fulfillment: link.fulfillment,
              addressLines: isCompleteAddress({
                  line1: link.shipLine1,
                  city: link.shipCity,
                  state: link.shipState,
                  postalCode: link.shipZip,
              })
                  ? addressLines({
                        fulfillment: "ship",
                        name: link.shipName,
                        line1: link.shipLine1,
                        line2: link.shipLine2,
                        city: link.shipCity,
                        state: link.shipState,
                        postalCode: link.shipZip,
                        country: link.shipCountry,
                        phone: null,
                    })
                  : null,
          }
        : null

    return {
        job: {
            id: job.id,
            title: job.job_title,
            status: job.status,
            completedAt: job.completed_at,
            method: job.fulfillment_method,
            carrier: job.carrier,
            trackingNumber: job.tracking_number,
            pickupDate: job.pickup_date,
            closeNotes: job.close_notes,
        },
        order,
        items,
        checks: {
            allSent: items.length > 0 && items.every((i) => i.stage != null),
            allDone: items.length > 0 && items.every((i) => i.stage === "done"),
            producedEntered: items.length > 0 && items.every((i) => i.produced != null),
            orderPaid,
        },
        doneCount: items.filter((i) => i.stage === "done").length,
        blockedReason:
            link && !orderPaid ? `Order #${link.number} is ${link.status}, not paid. It can't be closed yet.` : null,
    }
}
