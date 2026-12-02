// Custom Stickers Order Form - Admin
// app\(protected)\admin\job-orders\@forms\new-order\custom-sticker\page.tsx

import { asc } from "drizzle-orm"

import { db } from "@/db"
import { UsersTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { CustomStickerForm } from '@/features/admin/job-orders/new-order/custom-sticker/components/CustomStickerForm'
import { getProducts } from "@/features/products/queries/getProducts"

export const dynamic = "force-dynamic"   // always read fresh prices

export default async function Page() {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <section className="flex min-h-[50dvh] items-center justify-center p-6">
        <p className="text-muted-foreground">Only an admin can create orders.</p>
      </section>
    )
  }

  const [products, customers] = await Promise.all([
    getProducts(),
    db
      .select({ id: UsersTable.id, name: UsersTable.name, email: UsersTable.email })
      .from(UsersTable)
      .orderBy(asc(UsersTable.name)),
  ])

  return (
    <section className="min-h-full w-full min-w-0">
      <CustomStickerForm products={products} customers={customers} />
    </section>
  )
}
