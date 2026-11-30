// features/admin/vendors/schema/vendorSchema.ts
// One schema for the vendor form, used in the browser and again on the server.
// Every field is a string, because that is what a form gives us. The server turns them into numbers.

import { z } from "zod"

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`)

// Empty is allowed, anything else must pass the check
function emptyOr(check: (value: string) => boolean, message: string) {
    return z.string().trim().refine((value) => value === "" || check(value), message)
}

function isHttpUrl(value: string) {
    try {
        const url = new URL(value)
        return url.protocol === "http:" || url.protocol === "https:"
    } catch {
        return false
    }
}

const isMoney = (value: string) => /^\d{1,8}(\.\d{1,2})?$/.test(value)

export const vendorFormSchema = z.object({
    name: z.string().trim().min(2, "Enter the vendor's name.").max(120, "Keep the name under 120 characters."),
    slug: emptyOr(
        (value) => value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
        "Use lowercase letters, numbers and dashes only.",
    ),
    website: emptyOr(isHttpUrl, "Enter a full web address, like https://example.com."),
    logo_url: text(300),
    contact_name: text(120),
    contact_email: emptyOr((value) => z.string().email().safeParse(value).success, "Enter a valid email address."),
    contact_phone: text(40),
    account_number: text(60),
    address_line1: text(160),
    address_line2: text(160),
    city: text(80),
    state: text(40),
    postal_code: text(20),
    country: text(60),
    payment_terms: text(80),
    lead_time_days: emptyOr((value) => /^\d+$/.test(value) && Number(value) <= 365, "Enter whole days, from 0 to 365."),
    min_order_amount: emptyOr(isMoney, "Enter an amount like 250 or 250.50."),
    free_shipping_threshold: emptyOr(isMoney, "Enter an amount like 750 or 750.50."),
    notes: text(2000),
    is_active: z.boolean(),
})

export type VendorFormValues = z.infer<typeof vendorFormSchema>

export const emptyVendorValues: VendorFormValues = {
    name: "",
    slug: "",
    website: "",
    logo_url: "",
    contact_name: "",
    contact_email: "",
    contact_phone: "",
    account_number: "",
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "US",
    payment_terms: "",
    lead_time_days: "",
    min_order_amount: "",
    free_shipping_threshold: "",
    notes: "",
    is_active: true,
}
