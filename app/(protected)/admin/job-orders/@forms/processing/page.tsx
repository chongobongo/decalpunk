// Processing - nothing selected yet
// app\(protected)\admin\job-orders\@forms\processing\page.tsx
// Shown on /admin/job-orders/processing, next to the list of jobs in production.

export default function ProcessingIndexPage() {
    return (
        <main className="flex h-full min-h-[50dvh] flex-col items-center justify-center gap-2 p-6 text-center">
            <h2 className="text-xl font-semibold">In production</h2>
            <p className="max-w-sm text-muted-foreground">
                The jobs being worked on are listed on the right. Pick one to review or edit it.
            </p>
        </main>
    )
}
