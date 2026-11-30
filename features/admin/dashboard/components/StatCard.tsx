// features/admin/dashboard/components/StatCard.tsx
// One number on the admin front page. Links to the page where you act on it, when there is one.

import Link from "next/link"

export function StatCard({
    label,
    value,
    hint,
    href,
    tone = "default",
}: {
    label: string
    value: string | number
    hint?: string
    href?: string
    tone?: "default" | "warn"
}) {
    const body = (
        <div
            className={`flex h-full flex-col gap-1 rounded-lg border bg-white p-4 shadow-sm ${
                tone === "warn" ? "border-amber-300 bg-amber-50" : ""
            } ${href ? "transition-colors hover:bg-slate-50" : ""}`}
        >
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-2xl font-bold sm:text-3xl">{value}</p>
            {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
    )

    return href ? (
        <Link href={href} className="block">
            {body}
        </Link>
    ) : (
        body
    )
}
