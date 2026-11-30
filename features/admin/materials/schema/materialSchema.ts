// features/admin/materials/schema/materialSchema.ts
// One schema for the material form, used in the browser and again on the server.
// The text fields are strings, because that is what a form gives us. The server turns them into numbers.

import { z } from "zod"

export const materialFormSchema = z.object({
    name: z.string().trim().min(2, "Enter the material's name.").max(120, "Keep the name under 120 characters."),
    slug: z
        .string()
        .trim()
        .refine(
            (value) => value === "" || (value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)),
            "Use lowercase letters, numbers and dashes only.",
        ),
    category: z.string().trim().min(1, "Enter a category.").max(60, "Keep the category under 60 characters."),
    image_url: z.string().trim().max(300, "Keep this under 300 characters."),
    price_per_sq_ft: z
        .string()
        .trim()
        .min(1, "Enter a price per square foot.")
        .refine((value) => /^\d{1,6}(\.\d{1,4})?$/.test(value), "Enter an amount like 0.45 or 1.2500."),
    sort_order: z
        .string()
        .trim()
        .refine((value) => value === "" || /^\d{1,4}$/.test(value), "Enter a whole number, 0 or more."),
    is_active: z.boolean(),
    finish_ids: z.array(z.string().uuid()).max(50),
})

export type MaterialFormValues = z.infer<typeof materialFormSchema>

export const emptyMaterialValues: MaterialFormValues = {
    name: "",
    slug: "",
    category: "sticker",
    image_url: "",
    price_per_sq_ft: "",
    sort_order: "0",
    is_active: true,
    finish_ids: [],
}
