// features/admin/vendors/actions/vendor-actions.ts
// Add, update and delete a vendor. Admin only, and the form is checked again here on the server.
"use server"

import { and, eq, like, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { db } from "@/db"
import { VendorsTable } from "@/db/schemaDB"
import { getCurrentUser } from "@/services/clerk"
import { vendorFormSchema } from "@/features/admin/vendors/schema/vendorSchema"

export type VendorActionResult = {
    error: boolean
    message: string
    fieldErrors?: Record<string, string[] | undefined>
    redirectUrl?: string
}

const fail = (message: string, fieldErrors?: VendorActionResult["fieldErrors"]): VendorActionResult => ({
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
    return slug || "vendor"
}

// A slug nobody else uses: the base, or base-2, base-3, ...
async function uniqueSlug(base: string, exceptId?: string) {
    const rows = await db
        .select({ id: VendorsTable.id, slug: VendorsTable.slug })
        .from(VendorsTable)
        .where(like(VendorsTable.slug, `${base}%`))
    const taken = new Set(rows.filter((row) => row.id !== exceptId).map((row) => row.slug))

    if (!taken.has(base)) return base
    for (let n = 2; n < 100; n++) {
        if (!taken.has(`${base}-${n}`)) return `${base}-${n}`
    }
    return `${base}-${Date.now()}`
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim())
const numberOrNull = (value: string) => (value.trim() === "" ? null : Number(value))

function toRow(values: z.infer<typeof vendorFormSchema>, slug: string): typeof VendorsTable.$inferInsert {
    return {
        slug,
        name: values.name,
        logo_url: orNull(values.logo_url),
        website: orNull(values.website),
        contact_name: orNull(values.contact_name),
        contact_email: orNull(values.contact_email),
        contact_phone: orNull(values.contact_phone),
        account_number: orNull(values.account_number),
        address_line1: orNull(values.address_line1),
        address_line2: orNull(values.address_line2),
        city: orNull(values.city),
        state: orNull(values.state),
        postal_code: orNull(values.postal_code),
        country: orNull(values.country) ?? "US",
        payment_terms: orNull(values.payment_terms),
        lead_time_days: numberOrNull(values.lead_time_days),
        min_order_amount: numberOrNull(values.min_order_amount),
        free_shipping_threshold: numberOrNull(values.free_shipping_threshold),
        notes: orNull(values.notes),
        is_active: values.is_active,
    }
}

const SLUG_TAKEN = "That slug is already used by another vendor."

// Check the slug the person typed, or build one from the name
async function resolveSlug(values: z.infer<typeof vendorFormSchema>, exceptId?: string) {
    if (values.slug === "") return { slug: await uniqueSlug(slugify(values.name), exceptId) }

    const [clash] = await db
        .select({ id: VendorsTable.id })
        .from(VendorsTable)
        .where(
            exceptId
                ? and(eq(VendorsTable.slug, values.slug), ne(VendorsTable.id, exceptId))
                : eq(VendorsTable.slug, values.slug),
        )
        .limit(1)
    if (clash) return { error: fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] }) }

    return { slug: values.slug }
}

export async function createVendorAction(input: unknown): Promise<VendorActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to add vendors.")

    const parsed = vendorFormSchema.safeParse(input)
    if (!parsed.success) {
        return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    }

    const resolved = await resolveSlug(parsed.data)
    if ("error" in resolved && resolved.error) return resolved.error

    try {
        const [created] = await db
            .insert(VendorsTable)
            .values(toRow(parsed.data, resolved.slug as string))
            .returning({ id: VendorsTable.id })
        if (!created) return fail("The vendor could not be saved.")

        revalidatePath("/admin/vendors", "layout")
        return {
            error: false,
            message: `${parsed.data.name} was added.`,
            redirectUrl: `/admin/vendors/add-vendor?vendor=${created.id}`,
        }
    } catch (error) {
        if (pgCode(error) === "23505") return fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] })
        console.error("create vendor failed:", error)
        return fail("The vendor could not be saved. Please try again.")
    }
}

export async function updateVendorAction(vendorId: string, input: unknown): Promise<VendorActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to edit vendors.")
    if (!z.string().uuid().safeParse(vendorId).success) return fail("Invalid vendor.")

    const parsed = vendorFormSchema.safeParse(input)
    if (!parsed.success) {
        return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    }

    const resolved = await resolveSlug(parsed.data, vendorId)
    if ("error" in resolved && resolved.error) return resolved.error

    try {
        const [updated] = await db
            .update(VendorsTable)
            .set(toRow(parsed.data, resolved.slug as string))
            .where(eq(VendorsTable.id, vendorId))
            .returning({ id: VendorsTable.id })
        if (!updated) return fail("That vendor no longer exists.")

        revalidatePath("/admin/vendors", "layout")
        return { error: false, message: `${parsed.data.name} was saved.` }
    } catch (error) {
        if (pgCode(error) === "23505") return fail("Please fix the highlighted fields.", { slug: [SLUG_TAKEN] })
        console.error("update vendor failed:", error)
        return fail("The vendor could not be saved. Please try again.")
    }
}

export async function deleteVendorAction(vendorId: string): Promise<VendorActionResult> {
    if (!(await requireAdmin())) return fail("You do not have permission to delete vendors.")
    if (!z.string().uuid().safeParse(vendorId).success) return fail("Invalid vendor.")

    try {
        const [deleted] = await db
            .delete(VendorsTable)
            .where(eq(VendorsTable.id, vendorId))
            .returning({ name: VendorsTable.name })
        if (!deleted) return fail("That vendor no longer exists.")

        revalidatePath("/admin/vendors", "layout")
        return {
            error: false,
            message: `${deleted.name} was deleted.`,
            redirectUrl: "/admin/vendors/add-vendor",
        }
    } catch (error) {
        // A foreign key stops the delete while materials still point at this vendor
        if (pgCode(error) === "23503") {
            return fail("Materials still use this vendor, so it can't be deleted. Mark it inactive instead.")
        }
        console.error("delete vendor failed:", error)
        return fail("The vendor could not be deleted. Please try again.")
    }
}
