// features/admin/materials/actions/material-actions.ts
// Add, update and delete a material, and set which finishes it offers.
// Admin only, and the form is checked again here on the server.
"use server"

import { and, eq, inArray, like, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { db } from "@/db"
import { FinishesTable, MaterialFinishesTable, MaterialsTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { materialFormSchema } from "@/features/admin/materials/schema/materialSchema"

export type MaterialActionResult = {
    error: boolean
    message: string
    fieldErrors?: Record<string, string[] | undefined>
    redirectUrl?: string
}

type Values = z.infer<typeof materialFormSchema>

const fail = (message: string, fieldErrors?: MaterialActionResult["fieldErrors"]): MaterialActionResult => ({
    error: true,
    message,
    fieldErrors,
})

async function requireAdmin() {
    const user = await getCurrentUser({ allData: true })
    return user.userId != null && user.role === "admin"
}

// Drizzle wraps the database error, so the Postgres code can be one level down
function pgCode(error: unknown): string | undefined {
    const e = error as { code?: string; cause?: { code?: string } } | null
    return e?.cause?.code ?? e?.code
}

function slugify(name: string) {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60)
        .replace(/-+$/g, "")
    return slug || "material"
}

// A slug nobody else uses: the base, or base-2, base-3, ...
async function uniqueSlug(base: string, exceptId?: string) {
    const rows = await db
        .select({ id: MaterialsTable.id, slug: MaterialsTable.slug })
        .from(MaterialsTable)
        .where(like(MaterialsTable.slug, `${base}%`))
    const taken = new Set(rows.filter((row) => row.id !== exceptId).map((row) => row.slug))

    if (!taken.has(base)) return base
    for (let n = 2; n < 100; n++) {
        if (!taken.has(`${base}-${n}`)) return `${base}-${n}`
    }
    return `${base}-${Date.now()}`
}

const SLUG_TAKEN = "That slug is already used by another material."

// Check the slug the person typed, or build one from the name
async function resolveSlug(values: Values, exceptId?: string) {
    if (values.slug === "") return { slug: await uniqueSlug(slugify(values.name), exceptId) }

    const [clash] = await db
        .select({ id: MaterialsTable.id })
        .from(MaterialsTable)
        .where(
            exceptId
                ? and(eq(MaterialsTable.slug, values.slug), ne(MaterialsTable.id, exceptId))
                : eq(MaterialsTable.slug, values.slug),
        )
        .limit(1)
    if (clash) return { error: fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] }) }

    return { slug: values.slug }
}

// Only finishes that exist, so a stale checkbox can't break the save
async function validFinishIds(ids: string[]) {
    const unique = [...new Set(ids)]
    if (unique.length === 0) return []
    const rows = await db.select({ id: FinishesTable.id }).from(FinishesTable).where(inArray(FinishesTable.id, unique))
    return rows.map((row) => row.id)
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim())

export async function createMaterialAction(input: unknown): Promise<MaterialActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to add materials.")

    const parsed = materialFormSchema.safeParse(input)
    if (!parsed.success) {
        return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    }
    const values = parsed.data

    const resolved = await resolveSlug(values)
    if ("error" in resolved && resolved.error) return resolved.error
    const slug = resolved.slug as string

    const finishIds = await validFinishIds(values.finish_ids)

    try {
        const created = await db.transaction(async (tx) => {
            const [row] = await tx
                .insert(MaterialsTable)
                .values({
                    slug,
                    name: values.name,
                    image_url: orNull(values.image_url),
                    category: values.category,
                    price_per_sq_ft: Number(values.price_per_sq_ft),
                    sort_order: values.sort_order === "" ? 0 : Number(values.sort_order),
                    is_active: values.is_active,
                })
                .returning({ id: MaterialsTable.id })
            if (!row) return null

            if (finishIds.length > 0) {
                await tx
                    .insert(MaterialFinishesTable)
                    .values(finishIds.map((finish_id) => ({ material_id: row.id, finish_id })))
            }
            return row
        })
        if (!created) return fail("The material could not be saved.")

        revalidatePath("/admin/materials", "layout")
        return {
            error: false,
            message: `${values.name} was added.`,
            redirectUrl: `/admin/materials/add-material?material=${created.id}`,
        }
    } catch (error) {
        if (pgCode(error) === "23505") return fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] })
        console.error("create material failed:", error)
        return fail("The material could not be saved. Please try again.")
    }
}

export async function updateMaterialAction(materialId: string, input: unknown): Promise<MaterialActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to edit materials.")
    if (!z.string().uuid().safeParse(materialId).success) return fail("Invalid material.")

    const parsed = materialFormSchema.safeParse(input)
    if (!parsed.success) {
        return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    }
    const values = parsed.data

    const resolved = await resolveSlug(values, materialId)
    if ("error" in resolved && resolved.error) return resolved.error
    const slug = resolved.slug as string

    const finishIds = await validFinishIds(values.finish_ids)

    try {
        const updated = await db.transaction(async (tx) => {
            const [existing] = await tx
                .select({ id: MaterialsTable.id, linked: MaterialsTable.adhesive_media_id })
                .from(MaterialsTable)
                .where(eq(MaterialsTable.id, materialId))
            if (!existing) return false

            await tx
                .update(MaterialsTable)
                .set({
                    slug,
                    name: values.name,
                    image_url: orNull(values.image_url),
                    category: values.category,
                    sort_order: values.sort_order === "" ? 0 : Number(values.sort_order),
                    is_active: values.is_active,
                    // A material tied to a price list takes its price from there, so leave it alone
                    ...(existing.linked == null ? { price_per_sq_ft: Number(values.price_per_sq_ft) } : {}),
                })
                .where(eq(MaterialsTable.id, materialId))

            // Replace the finishes this material offers
            await tx.delete(MaterialFinishesTable).where(eq(MaterialFinishesTable.material_id, materialId))
            if (finishIds.length > 0) {
                await tx
                    .insert(MaterialFinishesTable)
                    .values(finishIds.map((finish_id) => ({ material_id: materialId, finish_id })))
            }
            return true
        })
        if (!updated) return fail("That material no longer exists.")

        revalidatePath("/admin/materials", "layout")
        return { error: false, message: `${values.name} was saved.` }
    } catch (error) {
        if (pgCode(error) === "23505") return fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] })
        console.error("update material failed:", error)
        return fail("The material could not be saved. Please try again.")
    }
}

export async function deleteMaterialAction(materialId: string): Promise<MaterialActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to delete materials.")
    if (!z.string().uuid().safeParse(materialId).success) return fail("Invalid material.")

    try {
        // Deleting also removes it from every product that offered it. Past orders keep their own copy of the name.
        const [deleted] = await db
            .delete(MaterialsTable)
            .where(eq(MaterialsTable.id, materialId))
            .returning({ name: MaterialsTable.name })
        if (!deleted) return fail("That material no longer exists.")

        revalidatePath("/admin/materials", "layout")
        return {
            error: false,
            message: `${deleted.name} was deleted.`,
            redirectUrl: "/admin/materials/add-material",
        }
    } catch (error) {
        if (pgCode(error) === "23503") {
            return fail("Something still uses this material, so it can't be deleted. Mark it inactive instead.")
        }
        console.error("delete material failed:", error)
        return fail("The material could not be deleted. Please try again.")
    }
}
