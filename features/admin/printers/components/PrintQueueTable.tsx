// Print Queue Table
// features\admin\printers\components\PrintQueueTable.tsx
// The items waiting to be printed, styled like the Job Orders list. Two columns, so it fits a narrow panel.

import Link from "next/link"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export type PrintQueueItem = {
    itemId: string // the sticker item id
    listId: string | null // the order (job list) the item belongs to
    status: string
    jobLabel: string
    summary: string
    quantity: number
    spares: number
    thumbnail: string | null
    dpi: number | null
    dueAt: Date | null
}

const STATUS_LABEL: Record<string, string> = {
    queued: "Queued",
    printing: "Printing",
    reprint: "Reprint",
}

const STATUS_STYLE: Record<string, string> = {
    queued: "bg-slate-200 text-slate-800",
    printing: "bg-blue-100 text-blue-800",
    reprint: "bg-orange-100 text-orange-800",
}

function formatDate(date: Date) {
    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "America/Los_Angeles",
    })
}

export function PrintQueueTable({
    items,
    activeItemId,
    emptyMessage = "Nothing is waiting to be printed.",
}: {
    items: PrintQueueItem[]
    activeItemId?: string | null
    emptyMessage?: string
}) {
    if (items.length === 0) {
        return (
            <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">
                {emptyMessage}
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
                            {/* w-full max-w-0 lets this cell take the spare width and cut long text short */}
                            <TableCell className="w-full max-w-0">
                                <Link
                                    href={
                                        item.listId
                                            ? `/admin/printers/job-details/${item.listId}?item=${item.itemId}`
                                            : `/admin/job-orders/processing/${item.itemId}`
                                    }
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
                                        <p className="truncate text-sm text-muted-foreground">{item.summary}</p>
                                        <p className="truncate text-xs text-muted-foreground">
                                            Qty {item.quantity}
                                            {item.spares > 0 ? ` + ${item.spares} spare` : ""}
                                        </p>
                                        {item.dpi != null && item.dpi < 150 ? (
                                            <p className="text-xs font-medium text-red-700">
                                                Low resolution, {item.dpi} DPI
                                            </p>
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
