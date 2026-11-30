// Vendors Button List / Component
// Reads the vendors from the database. Picking one opens it in the form, to update or delete.

import Link from "next/link"
import { asc, desc } from "drizzle-orm"

import { db } from "@/db"
import { VendorsTable } from "@/db/schemaDB"
import { Button } from "@/components/ui/button"

export async function VendorsButtonList({ activeId }: { activeId?: string | null }) {
    const vendors = await db
        .select({ id: VendorsTable.id, name: VendorsTable.name, is_active: VendorsTable.is_active })
        .from(VendorsTable)
        .orderBy(desc(VendorsTable.is_active), asc(VendorsTable.name))

    return (
        <section className="flex h-full min-h-0 flex-row bg-slate-200">
            <ul className="flex h-full shrink-0 flex-col gap-4 overflow-y-auto border-r-2 border-slate-900 p-5 [&>*]:shrink-0">
                <Button asChild className="bg-green-600">
                    <Link href="/admin/vendors/add-vendor">
                        <h3 className="text-xl font-bold text-white">Add Vendor</h3>
                    </Link>
                </Button>

                {vendors.map((vendor) => {
                    const active = vendor.id === activeId
                    return (
                        <Button
                            asChild
                            key={vendor.id}
                            className={
                                active
                                    ? "bg-amber-300 hover:bg-amber-200"
                                    : vendor.is_active
                                      ? "bg-slate-900"
                                      : "bg-slate-500"
                            }
                        >
                            <Link href={`/admin/vendors/add-vendor?vendor=${vendor.id}`}>
                                <h3 className={`text-xl font-bold ${active ? "text-black" : "text-white"}`}>
                                    {vendor.name}
                                    {vendor.is_active ? "" : " (inactive)"}
                                </h3>
                            </Link>
                        </Button>
                    )
                })}
            </ul>
        </section>
    )
}
