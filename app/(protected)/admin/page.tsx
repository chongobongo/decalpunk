// Admin Front Page - Decal Punk
// app/(protected)/admin/page.tsx

import Link from "next/link"
import { Protest_Strike } from "next/font/google"

import { getCurrentUser } from "@/services/clerk"
import { getAdminMetrics } from "@/features/admin/dashboard/db/get-metrics"
import { StatCard } from "@/features/admin/dashboard/components/StatCard"
import { Button } from "@/components/ui/button"
import { CreateUserDialog } from "@/features/admin/users/components/CreateUserDialog"

export const dynamic = "force-dynamic"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const dollars = (cents: number) => money.format(cents / 100)

const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Los_Angeles",
})

export default async function AdminPage() {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
        <p className="text-muted-foreground">Only an admin can see the metrics.</p>
      </main>
    )
  }

  const metrics = await getAdminMetrics()
  const { jobs, closed, attention, sales, recent } = metrics
  const average = sales.all.orders > 0 ? Math.round(sales.all.cents / sales.all.orders) : 0

  return (
    <main className="flex flex-1 flex-col bg-stone-100">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-4 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className={`${protestFont.className} text-3xl sm:text-4xl`}>Admin</h1>
            <p className="mt-1 text-sm text-muted-foreground">How the shop is doing right now.</p>
          </div>
          {/* The two buttons sit together at the right, instead of being spread across the header */}
          <div className="flex flex-wrap items-start gap-3">
            <CreateUserDialog />
            <Button asChild className="mt-6 bg-green-600 hover:bg-green-500">
              <Link href="/admin/financial">
                <h3 className="text-white text-xl font-bold">
                  Financial
                </h3>
              </Link>
            </Button>
          </div>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Jobs</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="In production"
              value={jobs.inProduction}
              href="/admin/job-orders/processing"
            />
            <StatCard
              label="Ready to close"
              value={jobs.ready}
              hint={jobs.ready > 0 ? "Waiting on you" : undefined}
              href="/admin/job-orders/close"
              tone={jobs.ready > 0 ? "warn" : "default"}
            />
            <StatCard label="Waiting to start" value={jobs.waiting} href="/admin/job-orders" />
            <StatCard label="Closed, last 7 days" value={closed.last7} />
            <StatCard label="Closed, last 30 days" value={closed.last30} />
            <StatCard label="Closed, all time" value={jobs.closed} />
            <StatCard
              label="Items on hold"
              value={attention.onHold}
              tone={attention.onHold > 0 ? "warn" : "default"}
            />
            <StatCard
              label="Items to reprint"
              value={attention.reprint}
              tone={attention.reprint > 0 ? "warn" : "default"}
            />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Sales</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Total sales" value={dollars(sales.all.cents)} hint={`${sales.all.orders} paid orders`} />
            <StatCard label="Last 30 days" value={dollars(sales.last30.cents)} hint={`${sales.last30.orders} orders`} />
            <StatCard label="Last 7 days" value={dollars(sales.last7.cents)} hint={`${sales.last7.orders} orders`} />
            <StatCard label="Average order" value={dollars(average)} />
          </div>
          <p className="text-xs text-muted-foreground">
            Counts orders that have been paid. Pending, cancelled and refunded orders are left out.
          </p>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Recently closed</h2>
          {recent.length === 0 ? (
            <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
              No jobs have been closed yet.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border bg-white">
              {recent.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    {job.listId ? (
                      <Link
                        href={`/admin/job-orders/job-edit/${job.listId}`}
                        className="truncate font-medium hover:underline"
                      >
                        {job.orderNumber != null ? `Job #${job.orderNumber}` : `Job: ${job.title ?? "Untitled"}`}
                      </Link>
                    ) : (
                      <p className="truncate font-medium">
                        {job.orderNumber != null ? `Job #${job.orderNumber}` : `Job: ${job.title ?? "Untitled"}`}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {job.completedAt ? `Closed ${dateTime.format(job.completedAt)}` : "Closed"}
                    </p>
                  </div>
                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
                    {job.method === "pickup" ? "Pickup" : "Shipped"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
