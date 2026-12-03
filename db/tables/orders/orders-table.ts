// Orders Table
// db\tables\orders\orders-table.ts

import { id, created_at, updated_at } from "@/db/schemaHelpers"
import { check, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core"
import { relations, sql } from "drizzle-orm"
import { UsersTable } from "../user-table"
import { ProductsTable } from "../products/products-table"
import { MaterialsTable } from "../materials/materials-ai"
import { JobOrdersTable, jobOrderFulfillmentEnum } from "../job-orders/job-orders-table"

export const orderStatusEnum = pgEnum("order_status", [
  "pending", "paid", "in_production", "shipped", "completed", "cancelled", "refunded",
  // An admin order that is accepted for production without being paid yet (pay later, or comped)
  "open",
])

// Where the order came from
export const orderSourceEnum = pgEnum("order_source", ["online", "admin"])

// The money side, kept apart from where the order is in production
export const paymentStatusEnum = pgEnum("payment_status", ["unpaid", "paid", "comped", "refunded"])

export const OrdersTable = pgTable(
  "orders",
  {
    id,
    order_number: integer().generatedAlwaysAsIdentity({ startWith: 1001 }),
    // Empty for a walk-in customer who has no account. The contact details below are the customer then.
    user_id: uuid().references(() => UsersTable.id, { onDelete: "restrict" }),
    status: orderStatusEnum().notNull().default("pending"),
    total_cents: integer().notNull(),
    currency: varchar().notNull().default("usd"),
    stripe_checkout_session_id: varchar().unique(),
    stripe_payment_intent_id: varchar(),
    paid_at: timestamp(),
    notes: text(),

    // Where it came from, and how it is paid
    source: orderSourceEnum().notNull().default("online"),
    payment_status: paymentStatusEnum().notNull().default("unpaid"),
    payment_method: varchar(),      // stripe, cash, check, card, invoice, comp
    payment_reference: varchar(),   // a check number, a receipt number, ...
    due_date: date({ mode: "string" }),
    comp_reason: text(),
    quoted_cents: integer(),        // the system price, kept when the charge differs (comped orders)
    created_by: uuid().references(() => UsersTable.id, { onDelete: "set null" }),

    // The customer as entered, so a walk-in without an account still has a name and email
    customer_name: varchar(),
    customer_email: varchar(),
    customer_phone: varchar(),

    // How it leaves the shop, and where it ships. Online orders always ship. An admin picks ship or pickup.
    fulfillment_method: jobOrderFulfillmentEnum(),
    shipping_name: varchar(),
    shipping_line1: varchar(),
    shipping_line2: varchar(),
    shipping_city: varchar(),
    shipping_state: varchar(),
    shipping_postal_code: varchar(),
    shipping_country: varchar(),
    created_at,
    updated_at,
  },
  t => [
    index("orders_user_idx").on(t.user_id, t.created_at),
    index("orders_status_idx").on(t.status),
    check("orders_total_nonnegative", sql`${t.total_cents} >= 0`),
  ]
)

export const OrderItemsTable = pgTable(
  "order_items",
  {
    id,
    order_id: uuid().notNull().references(() => OrdersTable.id, { onDelete: "cascade" }),
    product_id: uuid().references(() => ProductsTable.id, { onDelete: "set null" }),
    material_id: uuid().references(() => MaterialsTable.id, { onDelete: "set null" }),
    job_order_id: uuid().references(() => JobOrdersTable.id, { onDelete: "set null" }),
    product_name: varchar().notNull(),
    material_name: varchar().notNull(),
    shape: varchar().notNull(),
    finish: varchar().notNull(),
    size: varchar().notNull(),
    quantity: integer().notNull(),
    unit_cents: integer().notNull(),
    total_cents: integer().notNull(),
    image_url: varchar().notNull(),
    image_metadata: jsonb(),
    created_at,
  },
  t => [
    index("order_items_order_idx").on(t.order_id),
    check("order_items_valid", sql`${t.quantity} > 0 AND ${t.total_cents} >= 0`),
  ]
)

export const ordersRelations = relations(OrdersTable, ({ many }) => ({ items: many(OrderItemsTable) }))
export const orderItemsRelations = relations(OrderItemsTable, ({ one }) => ({
  order: one(OrdersTable, { fields: [OrderItemsTable.order_id], references: [OrdersTable.id] }),
}))