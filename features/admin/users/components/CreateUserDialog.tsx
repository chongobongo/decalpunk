"use client"

// features/admin/users/components/CreateUserDialog.tsx
// The "Create a User" button and its pop-up form. Uses the browser's own <dialog>, so it
// traps focus, closes on Escape, and dims the page without needing another package.

import { useRef } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { Button } from "@/components/ui/button"
import { actionToast } from "@/hooks/use-toast"
import { createUserSchema, emptyUserValues, type CreateUserValues } from "../schema/createUserSchema"
import { createUserAction } from "../actions/create-user"

const labelClass = "text-sm font-medium text-slate-900"
const controlClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
const errorClass = "text-sm text-destructive"

export function CreateUserDialog() {
    const router = useRouter()
    const dialogRef = useRef<HTMLDialogElement>(null)

    const form = useForm<CreateUserValues>({
        resolver: zodResolver(createUserSchema),
        defaultValues: emptyUserValues,
    })
    const {
        register,
        handleSubmit,
        setError,
        reset,
        formState: { errors, isSubmitting },
    } = form

    async function onSubmit(values: CreateUserValues) {
        const result = await createUserAction(values)

        if (result.error) {
            for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
                const message = messages?.[0]
                if (message) setError(field as keyof CreateUserValues, { message })
            }
            actionToast({ actionData: result })
            return
        }

        actionToast({ actionData: result })
        dialogRef.current?.close()
        router.refresh()
    }

    return (
        <>
            <Button type="button" className="mt-6 bg-amber-500 hover:bg-amber-300" onClick={() => dialogRef.current?.showModal()}>
                <h3 className="text-white text-xl font-bold">Create a User</h3>
            </Button>

            {/* m-auto puts it back in the middle, because the page's CSS reset removes the default centering */}
            <dialog
                ref={dialogRef}
                onClose={() => reset()}
                aria-labelledby="create-user-title"
                className="m-auto max-h-[90dvh] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border bg-white p-0 shadow-xl backdrop:bg-black/50"
            >
                <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 p-5">
                    <header>
                        <h2 id="create-user-title" className="text-xl font-semibold">
                            Create a user
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            This makes an account for the email. They can sign in later with an emailed code.
                        </p>
                    </header>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="cu-name" className={labelClass}>Name</label>
                        <input id="cu-name" autoComplete="off" className={controlClass} {...register("name")} />
                        {errors.name ? <p className={errorClass}>{errors.name.message}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="cu-email" className={labelClass}>Email</label>
                        <input id="cu-email" type="email" autoComplete="off" className={controlClass} {...register("email")} />
                        {errors.email ? <p className={errorClass}>{errors.email.message}</p> : null}
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 border-t pt-4">
                        <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => dialogRef.current?.close()}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? "Creating..." : "Create user"}
                        </Button>
                    </div>
                </form>
            </dialog>
        </>
    )
}
