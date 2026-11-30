// Material list next to the form
// app\(protected)\admin\materials\@list\add-material\page.tsx
// Keeps the list visible, and highlights the material being edited, even after a reload.

import { MaterialButtonList } from "@/features/admin/materials/components/MaterialButtonList"

export default async function MaterialsListNextToForm({
  searchParams,
}: {
  searchParams: Promise<{ material?: string }>
}) {
  const { material } = await searchParams

  return (
    <main className="relative flex min-h-0 flex-1 flex-col bg-stone-100">
      <MaterialButtonList activeId={material ?? null} />
    </main>
  )
}
