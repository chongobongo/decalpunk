// Close Job Page
// app\(protected)\admin\job-orders\@forms\close\page.tsx
// Lists jobs that are ready to close (every item passed QC), with a ship or pickup form,
// and recently closed jobs, which can be reopened.

import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm"
import { Protest_Strike } from "next/font/google"

import { db } from "@/db"
import {
    JobOrderProcessingTable,
    JobOrdersTable,
    OrderItemsTable,
    OrdersTable,
    UsersTable,
} from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { CloseJobForm, ReopenJobForm } from "@/features/admin/job-orders/processing/components/CloseJobForms"
import { addressLines, isCompleteAddress, type ShipTo } from "@/features/admin/job-orders/shipping/shipping-address"

export const dynamic = "force-dynamic"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

// An order in one of these states has been paid for
const PAID_STATUSES: readonly string[] = ["paid", "in_production", "shipped", "completed"]

// The ship-to address as lines, or null when the order has none on file
function shipLines(link: {
  ship_name: string | null
  ship_line1: string | null
  ship_line2: string | null
  ship_city: string | null
  ship_state: string | null
  ship_zip: string | null
  ship_country: string | null
}) {
  const ship: ShipTo = {
    fulfillment: "ship",
    name: link.ship_name,
    line1: link.ship_line1,
    line2: link.ship_line2,
    city: link.ship_city,
    state: link.ship_state,
    postalCode: link.ship_zip,
    country: link.ship_country,
    phone: null,
  }
  return isCompleteAddress(ship) ? addressLines(ship) : null
}

const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Los_Angeles",
})

function formatPickupDate(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return value
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  })
}

export default async function CloseForm() {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="w-full min-w-0 flex-1 p-4 sm:p-6">
        <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
          Only an admin can close jobs.
        </p>
      </main>
    )
  }

  const readyJobs = await db
    .select({ id: JobOrdersTable.id, job_title: JobOrdersTable.job_title })
    .from(JobOrdersTable)
    .where(eq(JobOrdersTable.status, "ready"))
    .orderBy(asc(JobOrdersTable.created_at))

  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const closedJobs = await db
    .select({
      id: JobOrdersTable.id,
      job_title: JobOrdersTable.job_title,
      completed_at: JobOrdersTable.completed_at,
      method: JobOrdersTable.fulfillment_method,
      carrier: JobOrdersTable.carrier,
      tracking_number: JobOrdersTable.tracking_number,
      pickup_date: JobOrdersTable.pickup_date,
      close_notes: JobOrdersTable.close_notes,
    })
    .from(JobOrdersTable)
    .where(and(eq(JobOrdersTable.status, "completed"), gte(JobOrdersTable.completed_at, since)))
    .orderBy(desc(JobOrdersTable.completed_at))
    .limit(20)

  const [inProductionRow] = await db
    .select({ total: count() })
    .from(JobOrdersTable)
    .where(eq(JobOrdersTable.status, "in_production"))
  const inProduction = inProductionRow?.total ?? 0

  const jobIds = [...readyJobs, ...closedJobs].map((job) => job.id)

  const items =
    jobIds.length === 0
      ? []
      : await db
          .select({
            job_order_id: JobOrderProcessingTable.job_order_id,
            product: JobOrderProcessingTable.product,
            shape: JobOrderProcessingTable.shape,
            size: JobOrderProcessingTable.size_label,
            quantity: JobOrderProcessingTable.quantity,
            produced: JobOrderProcessingTable.quantity_produced,
          })
          .from(JobOrderProcessingTable)
          .where(inArray(JobOrderProcessingTable.job_order_id, jobIds))

  const links =
    jobIds.length === 0
      ? []
      : await db
          .select({
            job_order_id: OrderItemsTable.job_order_id,
            order_number: OrdersTable.order_number,
            order_status: OrdersTable.status,
            ship_name: OrdersTable.shipping_name,
            ship_line1: OrdersTable.shipping_line1,
            ship_line2: OrdersTable.shipping_line2,
            ship_city: OrdersTable.shipping_city,
            ship_state: OrdersTable.shipping_state,
            ship_zip: OrdersTable.shipping_postal_code,
            ship_country: OrdersTable.shipping_country,
            fulfillment: OrdersTable.fulfillment_method,
            customer: sql<string>`coalesce(${OrdersTable.customer_name}, ${UsersTable.name}, 'Customer')`,
            email: sql<string>`coalesce(${OrdersTable.customer_email}, ${UsersTable.email}, '')`,
          })
          .from(OrderItemsTable)
          .innerJoin(OrdersTable, eq(OrderItemsTable.order_id, OrdersTable.id))
          .leftJoin(UsersTable, eq(OrdersTable.user_id, UsersTable.id))
          .where(inArray(OrderItemsTable.job_order_id, jobIds))

  const itemsByJob = new Map<string, typeof items>()
  for (const item of items) {
    const group = itemsByJob.get(item.job_order_id) ?? []
    group.push(item)
    itemsByJob.set(item.job_order_id, group)
  }

  const linkByJob = new Map<string, (typeof links)[number]>()
  for (const link of links) {
    if (link.job_order_id != null && !linkByJob.has(link.job_order_id)) linkByJob.set(link.job_order_id, link)
  }

  return (
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col gap-8 p-4 sm:p-6">
      <header>
        <h1 className={`${protestFont.className} text-3xl sm:text-4xl`}>Close jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A job is ready to close once every item has passed QC. {inProduction}{" "}
          {inProduction === 1 ? "job is" : "jobs are"} still in production.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Ready to close</h2>

        {readyJobs.length === 0 ? (
          <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
            No jobs are ready to close.
          </p>
        ) : (
          readyJobs.map((job) => {
            const link = linkByJob.get(job.id)
            const blocked =
              link && !PAID_STATUSES.includes(link.order_status)
                ? `Order #${link.order_number} is ${link.order_status}, not paid. It can't be closed yet.`
                : null

            return (
              <article key={job.id} className="flex flex-col gap-4 rounded-lg border bg-white p-4">
                <div>
                  <h3 className="font-semibold">
                    {link ? `#${link.order_number} · ` : ""}
                    {job.job_title ?? "Untitled job"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {link ? `${link.customer} · ${link.email}` : "Created in the admin area, no customer order"}
                  </p>
                </div>

                <ul className="flex flex-col gap-1 text-sm">
                  {(itemsByJob.get(job.id) ?? []).map((item, index) => (
                    <li key={index} className="flex flex-wrap justify-between gap-x-4">
                      <span>{[item.product, item.shape, item.size].filter(Boolean).join(" · ")}</span>
                      <span className="text-muted-foreground">
                        {item.produced ?? "-"} produced of {item.quantity} ordered
                      </span>
                    </li>
                  ))}
                </ul>

                <hr />

                <CloseJobForm
                  jobOrderId={job.id}
                  hasCustomer={Boolean(link?.email)}
                  blockedReason={blocked}
                  addressLines={link ? shipLines(link) : null}
                  defaultMethod={link?.fulfillment ?? "ship"}
                />
              </article>
            )
          })
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Closed in the last 14 days</h2>

        {closedJobs.length === 0 ? (
          <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
            Nothing has been closed recently.
          </p>
        ) : (
          closedJobs.map((job) => {
            const link = linkByJob.get(job.id)
            return (
              <article key={job.id} className="flex flex-col gap-3 rounded-lg border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {link ? `#${link.order_number} · ` : ""}
                      {job.job_title ?? "Untitled job"}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {job.completed_at ? `Closed ${dateTime.format(job.completed_at)}` : "Closed"}
                      {link ? ` · ${link.customer}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
                    {job.method === "pickup" ? "Pickup" : "Shipped"}
                  </span>
                </div>

                <p className="text-sm">
                  {job.method === "pickup"
                    ? `Pickup date: ${job.pickup_date ? formatPickupDate(job.pickup_date) : "-"}`
                    : `${job.carrier ?? "Carrier"}, tracking ${job.tracking_number ?? "-"}`}
                </p>
                {job.close_notes ? <p className="text-sm text-muted-foreground">{job.close_notes}</p> : null}

                <ReopenJobForm jobOrderId={job.id} />
              </article>
            )
          })
        )}
      </section>
    </main>
  )
}
