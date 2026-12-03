// features\admin\job-orders\new-order\custom-sticker\actions\create-admin-order.ts
// Creates an order for a customer from the admin side: paid now, pay later, or no charge.
// It becomes a normal order, so it flows through processing and close like an online one.
"use server"

import { eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { UTApi } from "uploadthing/server"

import { db } from "@/db"
import { OrderItemsTable, OrdersTable, UsersTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { quoteJob } from "@/features/products/queries/quoteJob"
import { fulfillOrder } from "@/features/orders/fulfill-order"
import { expireJobOrderListCache } from "@/features/admin/job-orders/orders-list/db/cache/job-order-list-cache"
import type { ImageMetadata } from "@/lib/getImageMetadata"
import { adminOrderFieldsSchema } from "../schema/adminOrderSchema"

const utapi = new UTApi()
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export type AdminOrderResult = {
    error: boolean
    message: string
    fieldErrors?: Record<string, string[] | undefined>
    redirectUrl?: string
}

const fail = (message: string, fieldErrors?: AdminOrderResult["fieldErrors"]): AdminOrderResult => ({
    error: true,
    message,
    fieldErrors,
})

const orNull = (value: string) => (value.trim() === "" ? null : value.trim())

export async function createAdminOrderAction(formData: FormData): Promise<AdminOrderResult> {
    const user = await getCurrentUser({ allData: true })
    if (user.userId == null || user.role !== "admin") return fail("You do not have permission to create orders.")
    const adminId = user.userId

    // The artwork
    const file = formData.get("image")
    if (!(file instanceof File)) return fail("Please upload the artwork.", { image: ["Please upload an artwork file"] })
    if (!file.type.startsWith("image/")) return fail("The artwork must be an image.", { image: ["File must be an image"] })
    if (file.size > MAX_IMAGE_BYTES) return fail("The artwork is too large.", { image: ["Image must be 10 MB or smaller"] })

    // Everything else on the form, checked again here because the browser can't be trusted
    let raw: unknown
    try {
        raw = JSON.parse(String(formData.get("payload") ?? ""))
    } catch {
        return fail("The form could not be read. Please try again.")
    }
    const parsed = adminOrderFieldsSchema.safeParse(raw)
    if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    const data = parsed.data

    let imageMetadata: ImageMetadata | null = null
    try {
        const meta: unknown = JSON.parse(String(formData.get("imageMetadata") ?? "null"))
        if (meta && typeof meta === "object") imageMetadata = meta as ImageMetadata
    } catch {
        // The metadata is only extra information, so a bad value is ignored
    }

    // The price comes from the catalog on the server, never from the browser
    const quote = await quoteJob({
        productId: data.product,
        materialId: data.material,
        finishName: data.finish,
        shapeName: data.shape,
        sizeLabel: data.size,
        quantity: Number(data.quantity),
    })
    if (!quote) {
        return fail("That combination isn't available. Check the product, material, finish, shape, size and quantity.")
    }

    // Who it is for: an account, or a walk-in with only contact details
    let customer: { userId: string | null; name: string; email: string | null; phone: string | null }
    if (data.customerMode === "account") {
        const [account] = await db
            .select({ id: UsersTable.id, name: UsersTable.name, email: UsersTable.email })
            .from(UsersTable)
            .where(eq(UsersTable.id, data.customerId))
        if (!account) return fail("That customer account wasn't found.", { customerId: ["Choose the customer's account."] })
        customer = { userId: account.id, name: account.name, email: account.email, phone: null }
    } else {
        customer = {
            userId: null,
            name: data.walkInName,
            email: orNull(data.walkInEmail),
            phone: orNull(data.walkInPhone),
        }
    }

    const uploaded = await utapi.uploadFiles(file)
    if (uploaded.error) {
        console.error("admin order upload failed:", uploaded.error)
        return fail("There was an error uploading the artwork.")
    }
    const imageUrl = uploaded.data.ufsUrl

    // Where it ships. Pickup orders have no address.
    const shipping =
        data.fulfillment === "ship"
            ? {
                  shipping_name: orNull(data.shipName) ?? customer.name,
                  shipping_line1: data.shipLine1,
                  shipping_line2: orNull(data.shipLine2),
                  shipping_city: data.shipCity,
                  shipping_state: data.shipState,
                  shipping_postal_code: data.shipZip,
                  shipping_country: "US",
              }
            : {}

    const paid = data.paymentMode === "paid"
    const comped = data.paymentMode === "comp"
    const now = new Date()

    const order = await db.transaction(async (tx) => {
        const [created] = await tx
            .insert(OrdersTable)
            .values({
                user_id: customer.userId,
                source: "admin",
                fulfillment_method: data.fulfillment,
                ...shipping,
                // An order paid now starts as paid. Pay later and no charge start as open.
                status: paid ? "paid" : "open",
                payment_status: paid ? "paid" : comped ? "comped" : "unpaid",
                payment_method: paid ? data.paymentMethod : comped ? "comp" : "invoice",
                payment_reference: paid ? orNull(data.paymentReference) : null,
                paid_at: paid ? now : null,
                due_date: data.paymentMode === "later" ? data.dueDate : null,
                comp_reason: comped ? data.compReason : null,
                total_cents: comped ? 0 : quote.totalCents,
                quoted_cents: quote.totalCents,
                created_by: adminId,
                customer_name: customer.name,
                customer_email: customer.email,
                customer_phone: customer.phone,
            })
            .returning()
        if (!created) throw new Error("Failed to create order")

        await tx.insert(OrderItemsTable).values({
            order_id: created.id,
            product_id: data.product,
            material_id: data.material,
            product_name: quote.productName,
            material_name: quote.materialName,
            shape: data.shape,
            finish: data.finish,
            size: data.size,
            quantity: Number(data.quantity),
            unit_cents: Math.round(quote.eachCents),
            total_cents: quote.totalCents,
            image_url: imageUrl,
            image_metadata: imageMetadata,
        })

        return created
    })

    // The same step a paid online order goes through: it creates the job list and the job
    try {
        await fulfillOrder(order, adminId)
    } catch (error) {
        console.error("admin order fulfillment failed:", error)
        await db.delete(OrdersTable).where(eq(OrdersTable.id, order.id)) // its items go with it
        return fail("The order could not be created, and nothing was saved. Please try again.")
    }

    expireJobOrderListCache()
    revalidatePath("/admin/job-orders", "layout")

    return {
        error: false,
        message: `Order #${order.order_number} was created.`,
        redirectUrl: "/admin/job-orders",
    }
}
