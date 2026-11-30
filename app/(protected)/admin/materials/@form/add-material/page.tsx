// Add, update or delete a material
// app\(protected)\admin\materials\@form\add-material\page.tsx
// /admin/materials/add-material               adds a new material
// /admin/materials/add-material?material=ID   updates or deletes that material

import Link from "next/link"
import { asc, count, eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import {
  FinishesTable,
  MaterialFinishesTable,
  MaterialsTable,
  ProductMaterialsTable,
} from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { MaterialForm } from "@/features/admin/materials/components/MaterialForm"
import { emptyMaterialValues, type MaterialFormValues } from "@/features/admin/materials/schema/materialSchema"

export const dynamic = "force-dynamic"

export default async function AddMaterialPage({
  searchParams,
}: {
  searchParams: Promise<{ material?: string }>
}) {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="flex min-h-[50dvh] items-center justify-center p-6">
        <p className="text-muted-foreground">Only an admin can manage materials.</p>
      </main>
    )
  }

  const { material: materialId } = await searchParams

  const finishes = await db
    .select({
      id: FinishesTable.id,
      name: FinishesTable.name,
      adjustment: FinishesTable.price_adjustment_per_sq_ft,
    })
    .from(FinishesTable)
    .where(eq(FinishesTable.is_active, true))
    .orderBy(asc(FinishesTable.sort_order), asc(FinishesTable.name))

  let defaults: MaterialFormValues = emptyMaterialValues
  let priceLocked = false
  let productCount = 0

  if (materialId) {
    const found = z.string().uuid().safeParse(materialId).success
      ? (await db.select().from(MaterialsTable).where(eq(MaterialsTable.id, materialId)).limit(1))[0]
      : undefined

    if (!found) {
      return (
        <main className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-muted-foreground">That material wasn&apos;t found. It may have been deleted.</p>
          <Link href="/admin/materials/add-material" className="underline">
            Add a new material
          </Link>
        </main>
      )
    }

    const offered = await db
      .select({ finishId: MaterialFinishesTable.finish_id })
      .from(MaterialFinishesTable)
      .where(eq(MaterialFinishesTable.material_id, found.id))

    const [usage] = await db
      .select({ total: count() })
      .from(ProductMaterialsTable)
      .where(eq(ProductMaterialsTable.material_id, found.id))

    defaults = {
      name: found.name,
      slug: found.slug,
      category: found.category,
      image_url: found.image_url ?? "",
      price_per_sq_ft: String(found.price_per_sq_ft),
      sort_order: String(found.sort_order),
      is_active: found.is_active,
      finish_ids: offered.map((row) => row.finishId),
    }
    priceLocked = found.adhesive_media_id != null
    productCount = usage?.total ?? 0
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      {/* The key makes the form start fresh when a different material is picked */}
      <MaterialForm
        key={materialId ?? "new"}
        materialId={materialId ?? null}
        defaults={defaults}
        finishes={finishes}
        priceLocked={priceLocked}
        productCount={productCount}
      />
    </main>
  )
}
