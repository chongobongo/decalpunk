// Vendor list next to the form
// app\(protected)\admin\vendors\@list\add-vendor\page.tsx
// Keeps the list visible, and highlights the vendor being edited, even after a reload.

import { VendorsButtonList } from "@/features/admin/vendors/components/VendorsButtonList"

export default async function VendorsListNextToForm({
  searchParams,
}: {
  searchParams: Promise<{ vendor?: string }>
}) {
  const { vendor } = await searchParams

  return (
    <main className="relative flex min-h-0 flex-1 flex-col bg-stone-100">
      <VendorsButtonList activeId={vendor ?? null} />
    </main>
  )
}
