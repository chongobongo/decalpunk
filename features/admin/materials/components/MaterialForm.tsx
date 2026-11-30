"use client"

// features/admin/materials/components/MaterialForm.tsx
// One form to add a material, or to update or delete the one picked from the list.

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"

import { ActionButton } from "@/components/ActionButton"
import { Button } from "@/components/ui/button"
import { actionToast } from "@/hooks/use-toast"
import { materialFormSchema, type MaterialFormValues } from "@/features/admin/materials/schema/materialSchema"
import {
    createMaterialAction,
    deleteMaterialAction,
    updateMaterialAction,
} from "@/features/admin/materials/actions/material-actions"

export type FinishOption = { id: string; name: string; adjustment: number }

const labelClass = "text-sm font-medium text-slate-900"
const controlClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
const errorClass = "text-sm text-destructive"
const hintClass = "text-xs text-muted-foreground"

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 })

export function MaterialForm({
    materialId,
    defaults,
    finishes,
    priceLocked,
    productCount,
}: {
    materialId: string | null // null means a new material
    defaults: MaterialFormValues
    finishes: FinishOption[]
    priceLocked: boolean // the price comes from a price list, so it can't be edited here
    productCount: number // how many products offer this material
}) {
    const router = useRouter()
    const editing = materialId != null
    const [deleteMessage, setDeleteMessage] = useState<string | null>(null)

    const form = useForm<MaterialFormValues>({
        resolver: zodResolver(materialFormSchema),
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

    const finishIds = watch("finish_ids")
    const imageUrl = watch("image_url")

    function toggleFinish(id: string, checked: boolean) {
        const next = checked ? [...finishIds, id] : finishIds.filter((existing) => existing !== id)
        setValue("finish_ids", next, { shouldDirty: true })
    }

    async function onSubmit(values: MaterialFormValues) {
        const result = editing ? await updateMaterialAction(materialId, values) : await createMaterialAction(values)

        if (result.error) {
            for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
                const message = messages?.[0]
                if (message) setError(field as keyof MaterialFormValues, { message })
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
                <h1 className="text-2xl font-bold">{editing ? `Edit ${defaults.name}` : "Add material"}</h1>
                {editing ? (
                    <Button asChild variant="outline" size="sm" type="button">
                        <Link href="/admin/materials/add-material">Add a new material instead</Link>
                    </Button>
                ) : null}
            </header>

            <fieldset className="flex flex-col gap-3 rounded-lg border bg-white p-4">
                <legend className="px-1 text-sm font-semibold">Basics</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="name" className={labelClass}>
                            Material name
                        </label>
                        <input id="name" className={controlClass} {...register("name")} />
                        {errors.name ? <p className={errorClass}>{errors.name.message}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="slug" className={labelClass}>
                            Slug
                        </label>
                        <input id="slug" className={controlClass} {...register("slug")} />
                        <p className={hintClass}>Leave blank to build it from the name.</p>
                        {errors.slug ? <p className={errorClass}>{errors.slug.message}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="category" className={labelClass}>
                            Category
                        </label>
                        <input id="category" className={controlClass} {...register("category")} />
                        {errors.category ? <p className={errorClass}>{errors.category.message}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="image_url" className={labelClass}>
                            Image
                        </label>
                        <div className="flex items-center gap-3">
                            {imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={imageUrl}
                                    alt=""
                                    className="h-12 w-12 shrink-0 rounded border bg-white object-contain"
                                />
                            ) : (
                                <div className="h-12 w-12 shrink-0 rounded border bg-slate-100" />
                            )}
                            <input id="image_url" className={controlClass} {...register("image_url")} />
                        </div>
                        <p className={hintClass}>A path like /images/custom-sticker/vinyl.png, or a web address.</p>
                        {errors.image_url ? <p className={errorClass}>{errors.image_url.message}</p> : null}
                    </div>
                </div>
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-lg border bg-white p-4">
                <legend className="px-1 text-sm font-semibold">Price and display</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="price_per_sq_ft" className={labelClass}>
                            Price per square foot ($)
                        </label>
                        <input
                            id="price_per_sq_ft"
                            type="number"
                            min={0}
                            step="0.0001"
                            readOnly={priceLocked}
                            className={`${controlClass} ${priceLocked ? "bg-muted text-muted-foreground" : ""}`}
                            {...register("price_per_sq_ft")}
                        />
                        <p className={hintClass}>
                            {priceLocked
                                ? "This price comes from the adhesive-backed price list, so it can't be changed here."
                                : "The base price before a finish is added."}
                        </p>
                        {errors.price_per_sq_ft ? <p className={errorClass}>{errors.price_per_sq_ft.message}</p> : null}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <label htmlFor="sort_order" className={labelClass}>
                            Sort order
                        </label>
                        <input
                            id="sort_order"
                            type="number"
                            min={0}
                            step="1"
                            className={controlClass}
                            {...register("sort_order")}
                        />
                        <p className={hintClass}>Lower numbers are listed first.</p>
                        {errors.sort_order ? <p className={errorClass}>{errors.sort_order.message}</p> : null}
                    </div>
                </div>

                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" {...register("is_active")} />
                    Active (turn this off to hide it from customers without deleting it)
                </label>
            </fieldset>

            <fieldset className="flex flex-col gap-3 rounded-lg border bg-white p-4">
                <legend className="px-1 text-sm font-semibold">Finishes offered</legend>
                {finishes.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No finishes have been set up yet.</p>
                ) : (
                    <ul className="grid gap-2 sm:grid-cols-2">
                        {finishes.map((finish) => (
                            <li key={finish.id}>
                                <label className="flex items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={finishIds.includes(finish.id)}
                                        onChange={(event) => toggleFinish(finish.id, event.target.checked)}
                                    />
                                    <span>
                                        {finish.name}
                                        <span className="text-muted-foreground">
                                            {finish.adjustment > 0 ? ` (adds ${money.format(finish.adjustment)} per sq ft)` : ""}
                                        </span>
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                )}
                {errors.finish_ids ? <p className={errorClass}>{errors.finish_ids.message}</p> : null}
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={isSubmitting || (editing && !isDirty)}>
                    {isSubmitting ? "Saving..." : editing ? "Save changes" : "Add material"}
                </Button>

                {editing ? (
                    <ActionButton
                        type="button"
                        variant="destructive"
                        requireAreYouSure
                        action={async () => {
                            const result = await deleteMaterialAction(materialId)
                            setDeleteMessage(result.error ? result.message : null)
                            if (!result.error) {
                                router.push(result.redirectUrl ?? "/admin/materials/add-material")
                            }
                            return result
                        }}
                    >
                        Delete material
                    </ActionButton>
                ) : null}
            </div>

            {editing ? (
                <p className={hintClass}>
                    {productCount > 0
                        ? `This material is used by ${productCount} ${productCount === 1 ? "product" : "products"}. Deleting it removes it from them. Untick Active to hide it from customers instead.`
                        : "Deleting is permanent. Untick Active to hide it from customers without deleting it."}
                </p>
            ) : null}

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
