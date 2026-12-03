// features/admin/users/schema/createUserSchema.ts
// The "Create a User" form. Used in the browser, and again on the server.

import { z } from "zod"

export const createUserSchema = z.object({
    name: z.string().trim().min(2, "Enter the user's name.").max(120, "Keep the name under 120 characters."),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200, "Keep the email under 200 characters."),
})

export type CreateUserValues = z.infer<typeof createUserSchema>

export const emptyUserValues: CreateUserValues = {
    name: "",
    email: "",
}
