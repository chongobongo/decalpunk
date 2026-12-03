// features\admin\job-orders\new-order\custom-sticker\schema\adminOrderSchema.ts
// Everything an admin order needs: the sticker, who it is for, and how it is paid.
// Used by the form in the browser, and again by the server action.

import { z } from "zod"
import { customStickerSchema } from "./customStickerSchema"

export const PAYMENT_METHODS = [
    { value: "cash", label: "Cash" },
    { value: "check", label: "Check" },
    { value: "card", label: "Card, in person" },
    { value: "other", label: "Other" },
] as const

const orderFields = customStickerSchema.omit({ image: true }).extend({
    // Who it is for
    customerMode: z.enum(["account", "walkin"]),
    customerId: z.string(),
    walkInName: z.string().trim().max(120, "Keep the name under 120 characters."),
    walkInEmail: z.string().trim().max(200, "Keep the email under 200 characters."),
    walkInPhone: z.string().trim().max(40, "Keep the phone number under 40 characters."),

    // How it leaves the shop. Shipping needs a US address.
    fulfillment: z.enum(["ship", "pickup"]),
    shipName: z.string().trim().max(120, "Keep the name under 120 characters."),
    shipLine1: z.string().trim().max(160, "Keep this under 160 characters."),
    shipLine2: z.string().trim().max(160, "Keep this under 160 characters."),
    shipCity: z.string().trim().max(80, "Keep the city under 80 characters."),
    shipState: z.string().trim().toUpperCase().max(2, "Use the 2-letter state, like CA."),
    shipZip: z.string().trim().max(10, "Keep this under 10 characters."),

    // How it is paid
    paymentMode: z.enum(["paid", "later", "comp"]),
    paymentMethod: z.string(),
    paymentReference: z.string().trim().max(100, "Keep this under 100 characters."),
    dueDate: z.string(),
    compReason: z.string().trim().max(300, "Keep the reason under 300 characters."),
})

type Fields = z.infer<typeof orderFields>

// The rules that depend on which option was chosen
function orderIssues(v: Fields) {
    const issues: { path: string; message: string }[] = []

    if (v.customerMode === "account") {
        if (!z.string().uuid().safeParse(v.customerId).success) {
            issues.push({ path: "customerId", message: "Choose the customer's account." })
        }
    } else {
        if (v.walkInName.length < 2) issues.push({ path: "walkInName", message: "Enter the customer's name." })
        if (v.walkInEmail !== "" && !z.string().email().safeParse(v.walkInEmail).success) {
            issues.push({ path: "walkInEmail", message: "Enter a valid email address." })
        }
    }

    if (v.fulfillment === "ship") {
        if (v.shipLine1.length < 3) issues.push({ path: "shipLine1", message: "Enter the street address." })
        if (v.shipCity.length < 2) issues.push({ path: "shipCity", message: "Enter the city." })
        if (!/^[A-Z]{2}$/.test(v.shipState)) issues.push({ path: "shipState", message: "Use the 2-letter state, like CA." })
        if (!/^\d{5}(-\d{4})?$/.test(v.shipZip)) {
            issues.push({ path: "shipZip", message: "Enter a ZIP code like 90046 or 90046-1234." })
        }
    }

    if (v.paymentMode === "paid" && !PAYMENT_METHODS.some((m) => m.value === v.paymentMethod)) {
        issues.push({ path: "paymentMethod", message: "Choose how it was paid." })
    }
    if (v.paymentMode === "later" && !/^\d{4}-\d{2}-\d{2}$/.test(v.dueDate)) {
        issues.push({ path: "dueDate", message: "Choose the date payment is due." })
    }
    if (v.paymentMode === "comp" && v.compReason.length < 3) {
        issues.push({ path: "compReason", message: "Say why this order has no charge." })
    }

    return issues
}

// The server checks everything except the file, which arrives separately
export const adminOrderFieldsSchema = orderFields.superRefine((v, ctx) => {
    for (const issue of orderIssues(v)) ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message })
})

// The form checks the artwork too
export const adminOrderFormSchema = orderFields
    .extend({ image: customStickerSchema.shape.image })
    .superRefine((v, ctx) => {
        for (const issue of orderIssues(v)) ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message })
    })
