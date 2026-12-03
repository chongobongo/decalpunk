// Processing Page - Admin
// app\(protected)\admin\job-orders\@forms\processing\[id]\page.tsx
// The [id] param is the STICKER ITEM id, the same id startProcessingAction redirects with.
// This page shows the item, moves it through the stages, runs the close checks for its job, and closes the job.

import Link from "next/link"
import { notFound } from "next/navigation"
import { eq } from "drizzle-orm"
import type { ReactNode } from "react"
import { z } from "zod"

import { db } from "@/db"
import { CustomStickersTable, JobOrderProcessingTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { Button } from "@/components/ui/button"
import { ProcessingControls } from "@/features/admin/job-orders/processing/components/ProcessingControls"
import { CloseJobForm, ReopenJobForm } from "@/features/admin/job-orders/processing/components/CloseJobForms"
import { getJobCloseContext } from "@/features/admin/job-orders/processing/db/job-checks"

export const dynamic = "force-dynamic"

// Only admins for now. Add "member" here when workers get access.
const ALLOWED_ROLES: readonly string[] = ["admin"]

const STATUS_LABEL: Record<string, string> = {
    queued: "Queued",
    printing: "Printing",
    printed: "Printed",
    finishing: "Finishing",
    qc: "Quality check",
    done: "Done",
    on_hold: "On hold",
    reprint: "Reprint",
}

const STATUS_STYLE: Record<string, string> = {
    queued: "bg-slate-200 text-slate-800",
    printing: "bg-blue-100 text-blue-800",
    printed: "bg-indigo-100 text-indigo-800",
    finishing: "bg-purple-100 text-purple-800",
    qc: "bg-amber-100 text-amber-800",
    done: "bg-green-100 text-green-800",
    on_hold: "bg-red-100 text-red-800",
    reprint: "bg-orange-100 text-orange-800",
}

function dpiBadge(dpi: number | null) {
    if (dpi == null) return { label: "Resolution unknown", style: "bg-slate-200 text-slate-800" }
    if (dpi >= 300) return { label: `${dpi} DPI, good`, style: "bg-green-100 text-green-800" }
    if (dpi >= 150) return { label: `${dpi} DPI, check quality`, style: "bg-amber-100 text-amber-800" }
    return { label: `${dpi} DPI, too low`, style: "bg-red-100 text-red-800" }
}

function formatDate(date: Date | null) {
    if (!date) return "-"
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "America/Los_Angeles",
    })
}

const JOB_LABEL: Record<string, string> = {
    new: "New",
    in_production: "In production",
    ready: "Ready to close",
    completed: "Closed",
    cancelled: "Cancelled",
}

const JOB_STYLE: Record<string, string> = {
    new: "bg-slate-200 text-slate-800",
    in_production: "bg-blue-100 text-blue-800",
    ready: "bg-green-100 text-green-800",
    completed: "bg-green-100 text-green-800",
    cancelled: "bg-red-100 text-red-800",
}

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

function Check({ done, children }: { done: boolean; children: ReactNode }) {
    return (
        <li className="flex items-start gap-2 text-sm">
            <span
                aria-hidden
                className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    done ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-500"
                }`}
            >
                {done ? "✓" : "○"}
            </span>
            <span className={done ? "" : "text-muted-foreground"}>{children}</span>
        </li>
    )
}

export default async function ProcessingPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params
    if (!z.string().uuid().safeParse(id).success) notFound()

    const user = await getCurrentUser({ allData: true })
    if (user.userId == null || !ALLOWED_ROLES.includes(user.role)) notFound()

    // The item this page is about: the id in the URL is the sticker item id
    const item = await db.query.CustomStickersTable.findFirst({
        where: eq(CustomStickersTable.id, id),
        columns: {
            id: true,
            job_order_id: true,
            product: true,
            shape: true,
            material: true,
            finish: true,
            size: true,
            quantity: true,
        },
    })
    if (item == null) notFound()

    const row = await db.query.JobOrderProcessingTable.findFirst({
        where: eq(JobOrderProcessingTable.custom_sticker_id, id),
    })

    // The item exists but was never sent to processing
    if (row == null) {
        return (
            <main className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 p-6 text-center">
                <h1 className="text-2xl font-bold">{item.product ?? "Sticker"}</h1>
                <p className="text-muted-foreground">
                    This item hasn&apos;t been sent to processing yet. Open the item and click Processing to start.
                </p>
                <Button asChild>
                    <Link href={`/admin/job-orders/attributes/${item.id}`}>Open item</Link>
                </Button>
            </main>
        )
    }

    const context = await getJobCloseContext(item.job_order_id)
    if (context == null) notFound()
    const { job, order, items: jobItems, checks } = context

    // Was the item edited after it was sent? The print specs below are the ones from when it was sent.
    const itemQuantity = Number(item.quantity) || 1
    const edited =
        (item.shape ?? "") !== (row.shape ?? "") ||
        (item.material ?? "") !== (row.material ?? "") ||
        (item.finish ?? "") !== (row.finish ?? "") ||
        (item.size ?? "") !== (row.size_label ?? "") ||
        itemQuantity !== row.quantity

    // A prepared print file wins over the customer's artwork
    const imageUrl = row.print_file_url ?? row.artwork_url
    const usingPrintFile = row.print_file_url != null
    const dpi = dpiBadge(row.effective_dpi)
    const printSize =
        row.print_width_in != null && row.print_height_in != null
            ? `${row.print_width_in} x ${row.print_height_in} in`
            : (row.size_label ?? "-")
    const totalToPrint = row.quantity + row.spare_count

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="truncate text-2xl font-bold">{row.product ?? "Sticker"}</h1>
                    <p className="text-sm text-muted-foreground">
                        {row.shape} · {row.material} · {row.finish}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        {order ? `Job #${order.number} · ` : ""}
                        {job.title ?? "Untitled job"}
                    </p>
                </div>
                <span
                    className={`rounded-full px-3 py-1 text-sm font-medium ${
                        STATUS_STYLE[row.status] ?? "bg-slate-200 text-slate-800"
                    }`}
                >
                    {STATUS_LABEL[row.status] ?? row.status}
                </span>
            </div>

            {/* Stage buttons: print, finish, QC, hold, reprint */}
            <ProcessingControls
                itemId={row.custom_sticker_id}
                status={row.status}
                quantity={row.quantity}
                quantityProduced={row.quantity_produced}
                holdReason={row.hold_reason}
            />

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                {/* Artwork viewer */}
                <section className="flex min-w-0 flex-col gap-3">
                    <div
                        className="flex items-center justify-center overflow-hidden rounded-lg border p-4"
                        style={{
                            backgroundColor: "#ffffff",
                            backgroundImage:
                                "conic-gradient(#e2e8f0 25%, #ffffff 0 50%, #e2e8f0 0 75%, #ffffff 0)",
                            backgroundSize: "24px 24px",
                        }}
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={imageUrl}
                            alt="Artwork to print"
                            className="max-h-[70vh] w-auto max-w-full object-contain"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Button asChild>
                            <a href={`/api/processing/${row.custom_sticker_id}/artwork`}>Download file</a>
                        </Button>
                        <Button asChild variant="outline">
                            <a href={imageUrl} target="_blank" rel="noopener noreferrer">
                                Open full size
                            </a>
                        </Button>
                        <span className={`rounded-full px-3 py-1 text-sm font-medium ${dpi.style}`}>
                            {dpi.label}
                        </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {usingPrintFile
                            ? `Showing the prepared print file${row.print_file_name ? ` (${row.print_file_name})` : ""}.`
                            : "Showing the customer's original artwork."}
                    </p>
                </section>

                {/* Print spec */}
                <aside className="flex flex-col gap-4 rounded-lg border bg-white p-4">
                    {edited ? (
                        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                            <p className="font-medium">This item was edited after it was sent to processing.</p>
                            <p className="mt-1">
                                Now: {[item.shape, item.material, item.finish, item.size].filter(Boolean).join(" · ")} ·
                                qty {itemQuantity}
                            </p>
                            <p className="mt-1">The specs below are from when it was sent.</p>
                        </div>
                    ) : null}

                    <h2 className="text-lg font-semibold">How to print</h2>
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                        <dt className="text-muted-foreground">Material</dt>
                        <dd className="font-medium">{row.material ?? "-"}</dd>

                        <dt className="text-muted-foreground">Finish</dt>
                        <dd className="font-medium">{row.finish ?? "-"}</dd>

                        <dt className="text-muted-foreground">Shape</dt>
                        <dd className="font-medium">{row.shape ?? "-"}</dd>

                        <dt className="text-muted-foreground">Print size</dt>
                        <dd className="font-medium">{printSize}</dd>

                        <dt className="text-muted-foreground">Quantity</dt>
                        <dd className="font-medium">{row.quantity}</dd>

                        <dt className="text-muted-foreground">Spares</dt>
                        <dd className="font-medium">{row.spare_count}</dd>

                        <dt className="text-muted-foreground">Print total</dt>
                        <dd className="font-semibold">{totalToPrint}</dd>

                        <dt className="text-muted-foreground">Printer</dt>
                        <dd className="font-medium">{row.printer ?? "-"}</dd>

                        <dt className="text-muted-foreground">Profile</dt>
                        <dd className="font-medium">{row.print_profile ?? "-"}</dd>
                    </dl>

                    <hr />

                    <h3 className="text-sm font-semibold">Artwork file</h3>
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                        <dt className="text-muted-foreground">Pixels</dt>
                        <dd className="font-medium">
                            {row.artwork_width_px && row.artwork_height_px
                                ? `${row.artwork_width_px} x ${row.artwork_height_px}`
                                : "-"}
                        </dd>

                        <dt className="text-muted-foreground">Type</dt>
                        <dd className="font-medium">{row.artwork_type ?? "-"}</dd>

                        <dt className="text-muted-foreground">File size</dt>
                        <dd className="font-medium">
                            {row.artwork_bytes ? `${(row.artwork_bytes / 1024).toFixed(0)} KB` : "-"}
                        </dd>

                        <dt className="text-muted-foreground">Queued</dt>
                        <dd className="font-medium">{formatDate(row.queued_at)}</dd>

                        <dt className="text-muted-foreground">Due</dt>
                        <dd className="font-medium">{formatDate(row.due_at)}</dd>
                    </dl>

                    {row.worker_notes ? (
                        <>
                            <hr />
                            <h3 className="text-sm font-semibold">Notes</h3>
                            <p className="whitespace-pre-wrap text-sm">{row.worker_notes}</p>
                        </>
                    ) : null}

                    {row.status === "on_hold" && row.hold_reason ? (
                        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                            On hold: {row.hold_reason}
                        </p>
                    ) : null}
                </aside>
            </div>

            {/* This job: its items, the close checks, and closing */}
            <section className="flex flex-col gap-5 rounded-lg border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-lg font-semibold">
                            {order ? `Job #${order.number} · ` : "Job · "}
                            {job.title ?? "Untitled job"}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            {order
                                ? `${order.customer} · ${order.email} · order ${order.status.replace("_", " ")}`
                                : "Created in the admin area, no customer order"}
                        </p>
                    </div>
                    <span
                        className={`rounded-full px-3 py-1 text-sm font-medium ${
                            JOB_STYLE[job.status] ?? "bg-slate-200 text-slate-800"
                        }`}
                    >
                        {JOB_LABEL[job.status] ?? job.status}
                    </span>
                </div>

                <ul className="flex flex-col gap-2">
                    {jobItems.map((jobItem) => {
                        const current = jobItem.id === item.id
                        return (
                            <li
                                key={jobItem.id}
                                className={`flex flex-wrap items-center gap-3 rounded-md border p-2 ${
                                    current ? "border-amber-300 bg-amber-50" : ""
                                }`}
                            >
                                {jobItem.img ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={jobItem.img}
                                        alt=""
                                        className="h-10 w-10 shrink-0 rounded border bg-white object-contain"
                                    />
                                ) : (
                                    <div className="h-10 w-10 shrink-0 rounded border bg-slate-100" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{jobItem.summary}</p>
                                    <p className="text-xs text-muted-foreground">
                                        Qty {jobItem.quantity ?? "-"}
                                        {jobItem.produced != null ? ` · ${jobItem.produced} produced` : ""}
                                    </p>
                                </div>
                                <span
                                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                        jobItem.stage
                                            ? (STATUS_STYLE[jobItem.stage] ?? "bg-slate-200 text-slate-800")
                                            : "bg-slate-100 text-slate-500"
                                    }`}
                                >
                                    {jobItem.stage ? (STATUS_LABEL[jobItem.stage] ?? jobItem.stage) : "Not sent"}
                                </span>
                                {current ? (
                                    <span className="text-xs text-muted-foreground">This item</span>
                                ) : (
                                    <Link
                                        className="text-sm underline"
                                        href={
                                            jobItem.stage
                                                ? `/admin/job-orders/processing/${jobItem.id}`
                                                : `/admin/job-orders/attributes/${jobItem.id}`
                                        }
                                    >
                                        {jobItem.stage ? "Open" : "Edit"}
                                    </Link>
                                )}
                            </li>
                        )
                    })}
                </ul>

                <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">Before this job can close</h3>
                    <ul className="flex flex-col gap-2">
                        <Check done={checks.allSent}>Every item has been sent to processing</Check>
                        <Check done={checks.allDone}>
                            Every item has passed QC ({context.doneCount} of {jobItems.length})
                        </Check>
                        <Check done={checks.producedEntered}>The quantity produced is entered for every item</Check>
                        <Check done={checks.orderPaid}>
                            {order ? `Order #${order.number} is paid` : "No customer order, so there's no payment to check"}
                        </Check>
                    </ul>
                </div>

                <hr />

                {job.status === "ready" ? (
                    <div className="flex flex-col gap-3">
                        <h3 className="text-sm font-semibold">Close this job</h3>
                        <CloseJobForm
                            jobOrderId={job.id}
                            hasCustomer={Boolean(order?.email)}
                            blockedReason={context.blockedReason}
                            addressLines={order?.addressLines ?? null}
                            defaultMethod={order?.fulfillment ?? "ship"}
                        />
                    </div>
                ) : job.status === "completed" ? (
                    <div className="flex flex-col gap-3">
                        <h3 className="text-sm font-semibold">This job is closed</h3>
                        <p className="text-sm">
                            {job.method === "pickup"
                                ? `Pickup date: ${job.pickupDate ? formatPickupDate(job.pickupDate) : "-"}`
                                : `${job.carrier ?? "Carrier"}, tracking ${job.trackingNumber ?? "-"}`}
                            {job.completedAt ? ` · closed ${formatDate(job.completedAt)}` : ""}
                        </p>
                        {job.closeNotes ? <p className="text-sm text-muted-foreground">{job.closeNotes}</p> : null}
                        <ReopenJobForm jobOrderId={job.id} />
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        The job can be closed here once every item has passed QC.
                    </p>
                )}
            </section>

            <div>
                <Button asChild variant="outline">
                    <Link href="/admin/job-orders">Back to job orders</Link>
                </Button>
            </div>
        </main>
    )
}