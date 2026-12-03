import Stripe from "stripe"
import { getStripe } from "@/lib/stripe"
import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { OrdersTable } from "@/db/schemaDB"
import { fulfillOrder } from "@/features/orders/fulfill-order"
import { expireJobOrderListCache } from "@/features/admin/job-orders/orders-list/db/cache/job-order-list-cache"


type ShippingDetails =
  | {
      name?: string | null
      address?: {
        line1?: string | null
        line2?: string | null
        city?: string | null
        state?: string | null
        postal_code?: string | null
        country?: string | null
      } | null
    }
  | null
  | undefined

// Stripe keeps the shipping address in one of two places, depending on the API version
function shippingFrom(session: Stripe.Checkout.Session) {
  const loose = session as unknown as {
    collected_information?: { shipping_details?: ShippingDetails } | null
    shipping_details?: ShippingDetails
  }
  const details = loose.collected_information?.shipping_details ?? loose.shipping_details
  const address = details?.address

  return {
    shipping_name: details?.name ?? null,
    shipping_line1: address?.line1 ?? null,
    shipping_line2: address?.line2 ?? null,
    shipping_city: address?.city ?? null,
    shipping_state: address?.state ?? null,
    shipping_postal_code: address?.postal_code ?? null,
    shipping_country: address?.country ?? null,
    customer_phone: session.customer_details?.phone ?? null,
  }
}

export async function POST(req: Request) {
  const body = await req.text()
  const sig = req.headers.get("stripe-signature")
  if (!sig) return new Response("Missing signature", { status: 400 })

  let event: Stripe.Event
  try {
event = getStripe().webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (e) {
    console.error("WEBHOOK signature failed:", e instanceof Error ? e.message : e)
    return new Response("Invalid signature", { status: 400 })
  }

  console.log("WEBHOOK received:", event.type, event.id)

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const s = event.data.object as Stripe.Checkout.Session
      const orderId = s.metadata?.orderId
      console.log("WEBHOOK session:", { orderId, payment_status: s.payment_status, amount_total: s.amount_total })

      if (!orderId) {
        console.error("WEBHOOK: no orderId in session metadata")
      } else if (s.payment_status !== "paid") {
        console.log("WEBHOOK: session not paid yet, skipping")
      } else {
        const [order] = await db.select().from(OrdersTable).where(eq(OrdersTable.id, orderId))
        console.log("WEBHOOK order lookup:", order?.id, order?.status, order?.total_cents)

        if (!order) {
          console.error("WEBHOOK: order not found in this database")
        } else {
          if (order.status === "pending") {
            if (s.amount_total === order.total_cents) {
              const shipping = shippingFrom(s)
              if (!shipping.shipping_line1) console.warn("WEBHOOK: paid order has no shipping address:", orderId)
              await db
                .update(OrdersTable)
                .set({
                  status: "paid",
                  payment_status: "paid",
                  payment_method: "stripe",
                  paid_at: new Date(),
                  ...shipping,
                  stripe_payment_intent_id: typeof s.payment_intent === "string" ? s.payment_intent : null,
                })
                .where(and(eq(OrdersTable.id, orderId), eq(OrdersTable.status, "pending")))
              console.log("WEBHOOK: order marked paid")
            } else {
              console.error("WEBHOOK amount mismatch:", { stripe: s.amount_total, expected: order.total_cents })
            }
          }

          const [current] = await db.select().from(OrdersTable).where(eq(OrdersTable.id, orderId))
          if (current?.status === "paid") {
            await fulfillOrder(current)
            // The admin job lists are cached, so tell them there is a new order
            expireJobOrderListCache()
            console.log("WEBHOOK: fulfillOrder finished")
          }
        }
      }
    }

    if (event.type === "checkout.session.expired") {
      const s = event.data.object as Stripe.Checkout.Session
      if (s.metadata?.orderId) {
        await db
          .update(OrdersTable)
          .set({ status: "cancelled" })
          .where(and(eq(OrdersTable.id, s.metadata.orderId), eq(OrdersTable.status, "pending")))
      }
    }
  } catch (e) {
    console.error("WEBHOOK handler failed:", e)
    return new Response("Handler error", { status: 500 })
  }

  return new Response("ok")
}