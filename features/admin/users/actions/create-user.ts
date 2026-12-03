// features/admin/users/actions/create-user.ts
// Creates a user from the admin side: an account in Clerk (so they can sign in later with their
// email), and the matching row in our database. Admin only.
"use server"

import { eq, sql } from "drizzle-orm"
import { clerkClient } from "@clerk/nextjs/server"
import { isClerkAPIResponseError } from "@clerk/nextjs/errors"

import { db } from "@/db"
import { UsersTable } from "@/db/schemaDB"
import { getCurrentUser, syncClerkUserMetadata } from "@/services/clerk"
import { insertUser } from "@/features/users/db/users"
import { createUserSchema } from "../schema/createUserSchema"

export type CreateUserResult = {
    error: boolean
    message: string
    fieldErrors?: Record<string, string[] | undefined>
}

const fail = (message: string, fieldErrors?: CreateUserResult["fieldErrors"]): CreateUserResult => ({
    error: true,
    message,
    fieldErrors,
})

export async function createUserAction(input: unknown): Promise<CreateUserResult> {
    const admin = await getCurrentUser({ allData: true })
    if (admin.userId == null || admin.role !== "admin") return fail("You do not have permission to create users.")

    const parsed = createUserSchema.safeParse(input)
    if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.error.flatten().fieldErrors)
    const data = parsed.data

    // Already one of our users?
    const [existing] = await db
        .select({ id: UsersTable.id })
        .from(UsersTable)
        .where(sql`lower(${UsersTable.email}) = ${data.email}`)
        .limit(1)
    if (existing) {
        return fail("Please fix the highlighted fields.", { email: ["A user with this email already exists."] })
    }

    // The account in Clerk. If one already has this email (for example one our database missed), use it.
    const [firstName, ...rest] = data.name.split(/\s+/)
    const lastName = rest.join(" ")

    let clerkUser
    try {
        const client = await clerkClient()
        const found = await client.users.getUserList({ emailAddress: [data.email], limit: 1 })
        clerkUser =
            found.data[0] ??
            (await client.users.createUser({
                emailAddress: [data.email],
                firstName,
                lastName: lastName || undefined,
                skipPasswordRequirement: true, // they sign in with an emailed code
            }))
    } catch (error) {
        console.error("create user (clerk) failed:", error)
        if (isClerkAPIResponseError(error)) {
            const message = error.errors[0]?.longMessage ?? "The account could not be created."
            return fail("Please fix the highlighted fields.", { email: [message] })
        }
        return fail("The account could not be created. Please try again.")
    }

    try {
        const user = await insertUser({
            clerkUserId: clerkUser.id,
            email: data.email,
            name: data.name,
            imageUrl: clerkUser.imageUrl,
            role: "user",
        })

        // Link the two. If this fails, the first sign-in repairs it.
        try {
            await syncClerkUserMetadata({ ...user, clerkUserId: clerkUser.id })
        } catch (error) {
            console.error("create user (metadata) failed:", error)
        }
    } catch (error) {
        console.error("create user (database) failed:", error)
        return fail("The user could not be saved. Please try again.")
    }

    return { error: false, message: `${data.name} was created.` }
}
