// Printers - Job Details
// app\(protected)\admin\printers\@form\job-details\[id]\page.tsx
// The [id] is the order (job list) id, like the job edit page. ?item=<id> highlights one item.

import { notFound } from "next/navigation"
import { z } from "zod"

import { getCurrentUser } from "@/services/clerk"
import { getJobDetails } from "@/features/admin/printers/db/get-job-details"
import { PrinterJobDetails } from "@/features/admin/printers/components/PrinterJobDetails"

export const dynamic = "force-dynamic"

export default async function PrinterJobDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ item?: string }>
}) {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="flex min-h-[50dvh] items-center justify-center p-6">
        <p className="text-muted-foreground">Only an admin can see job details.</p>
      </main>
    )
  }

  const { id } = await params
  const { item } = await searchParams
  if (!z.string().uuid().safeParse(id).success) notFound()

  const details = await getJobDetails(id)
  if (details == null) notFound()

  return (
    <main>
      <PrinterJobDetails details={details} activeItemId={item ?? null} />
    </main>
  )
}
