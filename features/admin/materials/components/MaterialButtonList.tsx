// Material Button List / Component
// features\admin\materials\components\MaterialButtonList.tsx
// Reads the materials from the database. Picking one opens it in the form, to update or delete.

import Link from "next/link"
import { asc, desc } from "drizzle-orm"

import { db } from "@/db"
import { MaterialsTable } from "@/db/schemaDB"
import { Button } from "@/components/ui/button"

export async function MaterialButtonList({ activeId }: { activeId?: string | null }) {
    const materials = await db
        .select({ id: MaterialsTable.id, name: MaterialsTable.name, is_active: MaterialsTable.is_active })
        .from(MaterialsTable)
        .orderBy(desc(MaterialsTable.is_active), asc(MaterialsTable.sort_order), asc(MaterialsTable.name))

    return (
        <section className="flex h-full min-h-0 flex-row bg-slate-200">
            <ul className="flex h-full shrink-0 flex-col gap-4 overflow-y-auto border-r-2 border-slate-900 p-5 [&>*]:shrink-0">
                <Button asChild className="bg-green-600">
                    <Link href="/admin/materials/add-material">
                        <h3 className="text-xl font-bold text-white">Add Material</h3>
                    </Link>
                </Button>

                {materials.map((material) => {
                    const active = material.id === activeId
                    return (
                        <Button
                            asChild
                            key={material.id}
                            className={
                                active
                                    ? "bg-amber-300 hover:bg-amber-200"
                                    : material.is_active
                                      ? "bg-slate-900"
                                      : "bg-slate-500"
                            }
                        >
                            <Link href={`/admin/materials/add-material?material=${material.id}`}>
                                <h3 className={`text-xl font-bold ${active ? "text-black" : "text-white"}`}>
                                    {material.name}
                                    {material.is_active ? "" : " (inactive)"}
                                </h3>
                            </Link>
                        </Button>
                    )
                })}
            </ul>
        </section>
    )
}
