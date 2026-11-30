"use client"

// features/admin/vendors/components/VendorForm.tsx
// One form to add a vendor, or to update or delete the one picked from the list.

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { ActionButton } from "@/components/ActionButton"
import { Button } from "@/components/ui/button"
import { actionToast } from "@/hooks/use-toast"
import { vendorFormSchema, type VendorFormValues } from "@/features/admin/vendors/schema/vendorSchema"
import {
    createVendorAction,
    deleteVendorAction,
    updateVendorAction,
} from "@/features/admin/vendors/actions/vendor-actions"

type TextFieldName = Exclude<keyof VendorFormValues, "notes" | "is_active">

type FieldConfig = {
    name: TextFieldName
    label: string
    type?: "text" | "email" | "url" | "tel" | "number"
    step?: string
    hint?: string
    wide?: boolean
}

const SECTIONS: { title: string; fields: FieldConfig[] }[] = [
    {
        title: "Basics",
        fields: [
            { name: "name", label: "Vendor name" },
            { name: "slug", label: "Slug", hint: "Leave blank to build it from the name." },
            { name: "website", label: "Website", type: "url", hint: "Start with https://" },
            { name: "logo_url", label: "Logo URL", hint: "A web address, or a path like /images/vendors/logo.png" },
        ],
    },
    {
        title: "Contact",
        fields: [
            { name: "contact_name", label: "Contact name" },
            { name: "contact_email", label: "Contact email", type: "email" },
            { name: "contact_phone", label: "Contact phone", type: "tel" },
            { name: "account_number", label: "Our account number" },
        ],
    },
    {
        title: "Address",
        fields: [
            { name: "address_line1", label: "Address line 1", wide: true },
            { name: "address_line2", label: "Address line 2", wide: true },
            { name: "city", label: "City" },
            { name: "state", label: "State" },
            { name: "postal_code", label: "Postal code" },
            { name: "country", label: "Country" },
        ],
    },
    {
        title: "Terms",
        fields: [
            { name: "payment_terms", label: "Payment terms", hint: "For example Net 30" },
            { name: "lead_time_days", label: "Lead time (days)", type: "number", step: "1" },
            { name: "min_order_amount", label: "Minimum order ($)", type: "number", step: "0.01" },
            { name: "free_shipping_threshold", label: "Free shipping over ($)", type: "number", step: "0.01" },
        ],
    },
]

const labelClass = "text-sm font-medium text-slate-900"
const controlClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
const errorClass = "text-sm text-destructive"
const hintClass = "text-xs text-muted-foreground"

export function VendorForm({
    vendorId,
    defaults,
}: {
    vendorId: string | null // null means a new vendor
    defaults: VendorFormValues
}) {
    const router = useRouter()
    const editing = vendorId != null
    const [deleteMessage, setDeleteMessage] = useState<string | null>(null)

    const form = useForm<VendorFormValues>({
        resolver: zodResolver(vendorFormSchema),
        defaultValues: defaults,
    })
    const {
        register,
        handleSubmit,
        setError,
        setValue,
        watch,
        reset,
        formState: { errors, isDirty, isSubmitting },
    } = form

    async function onSubmit(values: VendorFormValues) {
        const result = editing ? await updateVendorAction(vendorId, values) : await createVendorAction(values)

        if (result.error) {
            for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
                const message = messages?.[0]
                if (message) setError(field as keyof VendorFormValues, { message })
            }
            actionToast({ actionData: result })
            return
        }

        actionToast({ actionData: result })
        if (result.redirectUrl) {
            router.push(result.redirectUrl)
        } else {
            reset(values) // the saved values are the new starting point
            router.refresh()
        }
    }

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold">{editing ? `Edit ${defaults.name}` : "Add vendor"}</h1>
                {editing ? (
                    <Button asChild variant="outline" size="sm" type="button">
                        <Link href="/admin/vendors/add-vendor">Add a new vendor instead</Link>
                    </Button>
                ) : null}
            </header>

            {SECTIONS.map((section) => (
                <fieldset key={section.title} className="flex flex-col gap-3 rounded-lg border bg-white p-4">
                    <legend className="px-1 text-sm font-semibold">{section.title}</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {section.fields.map((field) => (
                            <div key={field.name} className={`flex flex-col gap-1.5 ${field.wide ? "sm:col-span-2" : ""}`}>
                                <label htmlFor={field.name} className={labelClass}>
                                    {field.label}
                                </label>
                                <input
                                    id={field.name}
                                    type={field.type ?? "text"}
                                    step={field.step}
                                    min={field.type === "number" ? 0 : undefined}
                                    className={controlClass}
                                    {...register(field.name)}
                                />
                                {field.hint ? <p className={hintClass}>{field.hint}</p> : null}
                                {errors[field.name] ? <p className={errorClass}>{errors[field.name]?.message}</p> : null}
                            </div>
                        ))}
                    </div>
                </fieldset>
            ))}

            <fieldset className="flex flex-col gap-4 rounded-lg border bg-white p-4">
                <legend className="px-1 text-sm font-semibold">Notes</legend>
                <div className="flex flex-col gap-1.5">
                    <label htmlFor="notes" className={labelClass}>
                        Notes
                    </label>
                    <textarea
                        id="notes"
                        rows={3}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        {...register("notes")}
                    />
                    {errors.notes ? <p className={errorClass}>{errors.notes.message}</p> : null}
                </div>
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" {...register("is_active")} />
                    Active (turn this off to stop using a vendor without deleting it)
                </label>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={isSubmitting || (editing && !isDirty)}>
                    {isSubmitting ? "Saving..." : editing ? "Save changes" : "Add vendor"}
                </Button>

                {editing ? (
                    <ActionButton
                        type="button"
                        variant="destructive"
                        requireAreYouSure
                        action={async () => {
                            const result = await deleteVendorAction(vendorId)
                            setDeleteMessage(result.error ? result.message : null)
                            if (!result.error) {
                                router.push(result.redirectUrl ?? "/admin/vendors/add-vendor")
                            }
                            return result
                        }}
                    >
                        Delete vendor
                    </ActionButton>
                ) : null}
            </div>

            {deleteMessage ? (
                <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                    <p>{deleteMessage}</p>
                    {watch("is_active") ? (
                        <div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isSubmitting}
                                onClick={() => {
                                    setValue("is_active", false, { shouldDirty: true })
                                    setDeleteMessage(null)
                                    void handleSubmit(onSubmit)()
                                }}
                            >
                                Mark inactive instead
                            </Button>
                        </div>
                    ) : null}
                </div>
            ) : null}
        </form>
    )
}
