// Add, update or delete a vendor
// app\(protected)\admin\vendors\@form\add-vendor\page.tsx
// /admin/vendors/add-vendor            adds a new vendor
// /admin/vendors/add-vendor?vendor=ID  updates or deletes that vendor

import Link from "next/link"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/db"
import { VendorsTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { VendorForm } from "@/features/admin/vendors/components/VendorForm"
import { emptyVendorValues, type VendorFormValues } from "@/features/admin/vendors/schema/vendorSchema"

export const dynamic = "force-dynamic"

function toFormValues(vendor: typeof VendorsTable.$inferSelect): VendorFormValues {
  return {
    name: vendor.name,
    slug: vendor.slug,
    website: vendor.website ?? "",
    logo_url: vendor.logo_url ?? "",
    contact_name: vendor.contact_name ?? "",
    contact_email: vendor.contact_email ?? "",
    contact_phone: vendor.contact_phone ?? "",
    account_number: vendor.account_number ?? "",
    address_line1: vendor.address_line1 ?? "",
    address_line2: vendor.address_line2 ?? "",
    city: vendor.city ?? "",
    state: vendor.state ?? "",
    postal_code: vendor.postal_code ?? "",
    country: vendor.country ?? "",
    payment_terms: vendor.payment_terms ?? "",
    lead_time_days: vendor.lead_time_days == null ? "" : String(vendor.lead_time_days),
    min_order_amount: vendor.min_order_amount == null ? "" : String(vendor.min_order_amount),
    free_shipping_threshold: vendor.free_shipping_threshold == null ? "" : String(vendor.free_shipping_threshold),
    notes: vendor.notes ?? "",
    is_active: vendor.is_active,
  }
}

export default async function AddVendorsPage({
  searchParams,
}: {
  searchParams: Promise<{ vendor?: string }>
}) {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="flex min-h-[50dvh] items-center justify-center p-6">
        <p className="text-muted-foreground">Only an admin can manage vendors.</p>
      </main>
    )
  }

  const { vendor: vendorId } = await searchParams

  let defaults = emptyVendorValues

  if (vendorId) {
    const found = z.string().uuid().safeParse(vendorId).success
      ? (await db.select().from(VendorsTable).where(eq(VendorsTable.id, vendorId)).limit(1))[0]
      : undefined

    if (!found) {
      return (
        <main className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-muted-foreground">That vendor wasn&apos;t found. It may have been deleted.</p>
          <Link href="/admin/vendors/add-vendor" className="underline">
            Add a new vendor
          </Link>
        </main>
      )
    }
    defaults = toFormValues(found)
  }

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      {/* The key makes the form start fresh when a different vendor is picked */}
      <VendorForm key={vendorId ?? "new"} vendorId={vendorId ?? null} defaults={defaults} />
    </main>
  )
}
