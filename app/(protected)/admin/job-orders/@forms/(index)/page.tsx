// Job Orders front panel
// app\(protected)\admin\job-orders\@forms\(index)\page.tsx
// The job numbers: how many jobs, what is open, and what needs attention.

import Link from "next/link"
import { Protest_Strike } from "next/font/google"

import { Button } from "@/components/ui/button"
import { getCurrentUser } from "@/services/clerk"
import { getJobMetrics } from "@/features/admin/dashboard/db/get-job-metrics"
import { StatCard } from "@/features/admin/dashboard/components/StatCard"

export const dynamic = "force-dynamic"

const protestFont = Protest_Strike({
    subsets: ["latin"],
    weight: "400",
})

export default async function Orders() {
    const user = await getCurrentUser({ allData: true })
    if (user.userId == null || user.role !== "admin") {
        return (
            <main className="flex h-full min-h-0 items-center justify-center p-6">
                <p className="text-muted-foreground">Only an admin can see the job numbers.</p>
            </main>
        )
    }

    const metrics = await getJobMetrics()

    return (
        <main className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className={`${protestFont.className} text-3xl sm:text-4xl`}>Job orders</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Where every job stands right now.</p>
                </div>
                <Button asChild className="bg-green-600 hover:bg-green-500">
                    <Link href="/admin/job-orders/new-order/custom-sticker">Create New Order</Link>
                </Button>
            </header>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard label="Total jobs" value={metrics.totalJobs} hint="Everything ever placed" />
                <StatCard label="Open orders" value={metrics.openOrders} hint="Still have unfinished jobs" href="/admin/job-orders" />
                <StatCard label="Waiting to start" value={metrics.waiting} href="/admin/job-orders" />
                <StatCard label="In production" value={metrics.inProduction} href="/admin/job-orders/processing" />
                <StatCard
                    label="Ready to close"
                    value={metrics.ready}
                    hint={metrics.ready > 0 ? "Waiting on you" : undefined}
                    href="/admin/job-orders/close"
                    tone={metrics.ready > 0 ? "warn" : "default"}
                />
                <StatCard label="Closed, last 7 days" value={metrics.closedLast7} />
                <StatCard label="Items on hold" value={metrics.onHold} tone={metrics.onHold > 0 ? "warn" : "default"} />
                <StatCard label="Items to reprint" value={metrics.reprint} tone={metrics.reprint > 0 ? "warn" : "default"} />
            </div>
        </main>
    )
}
