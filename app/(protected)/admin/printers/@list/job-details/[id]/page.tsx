// Print queue next to a job's details
// app/(protected)/admin/printers/@list/job-details/[id]/page.tsx
// Keeps the queue visible, with the open item highlighted, even after a reload.

import { PrintQueue } from "@/features/admin/printers/components/PrintQueue"

export const dynamic = "force-dynamic"

export default async function PrintQueueNextToDetails({
  searchParams,
}: {
  searchParams: Promise<{ item?: string }>
}) {
  const { item } = await searchParams
  return <PrintQueue activeItemId={item ?? null} />
}
