// PrinterJobDetails.tsx
// features\admin\printers\components\PrinterJobDetails.tsx
// The job details a printer needs: every job in the order, and each item's artwork, specs and stage.
// Shaped like the job edit page, but read-only. Printing happens on the item's processing page.

import { Fragment } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { JobDetails } from "@/features/admin/printers/db/get-job-details"

const PRODUCT_LABELS: Record<string, string> = {
    custom_sticker: "Custom Sticker",
    label: "Label",
    decal: "Decal",
}

const STATUS_LABELS: Record<string, string> = {
    new: "New",
    in_production: "In production",
    ready: "Ready",
    completed: "Completed",
    cancelled: "Cancelled",
}

const STAGE_LABELS: Record<string, string> = {
    queued: "Queued",
    printing: "Printing",
    printed: "Printed",
    finishing: "Finishing",
    qc: "QC",
    done: "Done",
    on_hold: "On hold",
    reprint: "Reprint",
}

const STAGE_STYLES: Record<string, string> = {
    queued: "bg-slate-200 text-slate-800",
    printing: "bg-blue-100 text-blue-800",
    printed: "bg-indigo-100 text-indigo-800",
    finishing: "bg-purple-100 text-purple-800",
    qc: "bg-amber-100 text-amber-800",
    done: "bg-green-100 text-green-800",
    on_hold: "bg-red-100 text-red-800",
    reprint: "bg-orange-100 text-orange-800",
}

// Dates are formatted on the server, so pin the time zone (otherwise it uses the server's).
const dateFormat = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Los_Angeles",
})

export function PrinterJobDetails({
    details,
    activeItemId,
}: {
    details: JobDetails
    activeItemId?: string | null
}) {
    const { list, order, jobs } = details

    return (
        <section className="flex flex-col gap-4 p-5">
            <div>
                <h2 className="text-lg font-semibold">
                    {order ? `Job #${order.number} · ` : ""}
                    {list.title ?? "Untitled order"}
                </h2>
                <p className="text-sm text-muted-foreground">
                    {order ? `${order.customer} · ` : ""}
                    {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
                </p>
            </div>

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Job</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Items</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {jobs.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center text-muted-foreground">
                                No jobs in this order yet.
                            </TableCell>
                        </TableRow>
                    ) : (
                        jobs.map((job) => (
                            <Fragment key={job.id}>
                                <TableRow>
                                    <TableCell>
                                        <div className="font-medium">{job.title ?? "Untitled job"}</div>
                                    </TableCell>
                                    <TableCell>{PRODUCT_LABELS[job.productType] ?? job.productType}</TableCell>
                                    <TableCell>{job.items.length}</TableCell>
                                    <TableCell>{STATUS_LABELS[job.status] ?? job.status}</TableCell>
                                    <TableCell>{dateFormat.format(job.createdAt)}</TableCell>
                                </TableRow>

                                {/* The items in this job: artwork, specs, stage, and the print actions */}
                                <TableRow>
                                    <TableCell colSpan={5} className="bg-muted/30">
                                        {job.items.length === 0 ? (
                                            <p className="text-sm text-muted-foreground">No items.</p>
                                        ) : (
                                            <ul className="flex flex-col gap-2">
                                                {job.items.map((item, index) => (
                                                    <li
                                                        key={item.id}
                                                        className={`flex flex-wrap items-center gap-4 rounded-md p-2 text-sm ${
                                                            item.id === activeItemId ? "border border-amber-300 bg-amber-50" : ""
                                                        }`}
                                                    >
                                                        <span className="w-6 text-muted-foreground">{index + 1}.</span>
                                                        {item.img ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={item.img}
                                                                alt=""
                                                                width={64}
                                                                height={64}
                                                                className="h-16 w-16 shrink-0 rounded border bg-white object-contain"
                                                            />
                                                        ) : (
                                                            <span className="h-16 w-16 shrink-0 rounded border bg-slate-100" />
                                                        )}
                                                        <div className="flex min-w-0 flex-col">
                                                            <span className="font-medium">{item.product ?? "Sticker"}</span>
                                                            <span className="text-muted-foreground">
                                                                {[item.shape, item.material, item.finish, item.size]
                                                                    .filter(Boolean)
                                                                    .join(" · ")}
                                                            </span>
                                                            {item.dpi != null && item.dpi < 150 ? (
                                                                <span className="text-xs font-medium text-red-700">
                                                                    Low resolution, {item.dpi} DPI
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                        <span className="ml-auto">
                                                            Qty {item.quantity ?? "-"}
                                                            {item.spares > 0 ? ` + ${item.spares} spare` : ""}
                                                        </span>

                                                        {item.stage ? (
                                                            <>
                                                                <span
                                                                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                                                                        STAGE_STYLES[item.stage] ?? "bg-slate-200 text-slate-800"
                                                                    }`}
                                                                >
                                                                    {STAGE_LABELS[item.stage] ?? item.stage}
                                                                </span>
                                                                <Button asChild size="sm" variant="outline">
                                                                    <a href={`/api/processing/${item.id}/artwork`}>Download artwork</a>
                                                                </Button>
                                                                <Button asChild size="sm" className="bg-slate-900">
                                                                    <Link href={`/admin/job-orders/processing/${item.id}`}>
                                                                        <h3 className="text-md text-center text-slate-100">Open in Processing</h3>
                                                                    </Link>
                                                                </Button>
                                                            </>
                                                        ) : (
                                                            <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                                                                Not sent to processing
                                                            </span>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </TableCell>
                                </TableRow>
                            </Fragment>
                        ))
                    )}
                </TableBody>
            </Table>
        </section>
    )
}
