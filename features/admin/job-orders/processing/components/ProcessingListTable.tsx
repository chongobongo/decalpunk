// features/admin/job-orders/processing/components/ProcessingListTable.tsx
// The list of items being processed, styled like the Open job orders list.

import Link from "next/link"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export type ProcessingListItem = {
    itemId: string // the sticker item id, which is the id in the processing page URL
    status: string
    jobLabel: string
    summary: string
    quantity: number
    thumbnail: string | null
    dpi: number | null
    dueAt: Date | null
}

const STATUS_LABEL: Record<string, string> = {
    queued: "Queued",
    printing: "Printing",
    printed: "Printed",
    finishing: "Finishing",
    qc: "QC",
    on_hold: "On hold",
    reprint: "Reprint",
}

const STATUS_STYLE: Record<string, string> = {
    queued: "bg-slate-200 text-slate-800",
    printing: "bg-blue-100 text-blue-800",
    printed: "bg-indigo-100 text-indigo-800",
    finishing: "bg-purple-100 text-purple-800",
    qc: "bg-amber-100 text-amber-800",
    on_hold: "bg-red-100 text-red-800",
    reprint: "bg-orange-100 text-orange-800",
}

function formatDate(date: Date) {
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "America/Los_Angeles",
    })
}

export function ProcessingListTable({
    items,
    activeItemId,
}: {
    items: ProcessingListItem[]
    activeItemId?: string | null
}) {
    if (items.length === 0) {
        return (
            <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
                Nothing is being processed.
            </p>
        )
    }

    return (
        <div className="overflow-hidden rounded-lg border bg-white">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead className="text-right">Stage</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {items.map((item) => (
                        <TableRow
                            key={item.itemId}
                            className={item.itemId === activeItemId ? "bg-amber-50" : "hover:bg-slate-50"}
                        >
                            <TableCell>
                                <Link
                                    href={`/admin/job-orders/processing/${item.itemId}`}
                                    className="flex min-w-0 items-center gap-3"
                                >
                                    {item.thumbnail ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={item.thumbnail}
                                            alt=""
                                            className="h-12 w-12 shrink-0 rounded border bg-white object-contain"
                                        />
                                    ) : (
                                        <div className="h-12 w-12 shrink-0 rounded border bg-slate-100" />
                                    )}
                                    <div className="min-w-0">
                                        <p className="truncate font-medium">{item.jobLabel}</p>
                                        <p className="truncate text-sm text-muted-foreground">
                                            {item.summary} · x{item.quantity}
                                        </p>
                                        {item.dpi != null && item.dpi < 150 ? (
                                            <p className="text-xs font-medium text-red-700">Low resolution, {item.dpi} DPI</p>
                                        ) : null}
                                    </div>
                                </Link>
                            </TableCell>
                            <TableCell className="text-right">
                                <span
                                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                                        STATUS_STYLE[item.status] ?? "bg-slate-200 text-slate-800"
                                    }`}
                                >
                                    {STATUS_LABEL[item.status] ?? item.status}
                                </span>
                                {item.dueAt ? (
                                    <p className="mt-1 text-xs text-muted-foreground">Due {formatDate(item.dueAt)}</p>
                                ) : null}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}
