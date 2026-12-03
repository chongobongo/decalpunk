// Custom Sticker Form - Component
// features\admin\job-orders\new-order\custom-sticker\components\CustomStickerForm.tsx
// Creates an order from the admin side: the sticker, who it is for, and how it is paid.

"use client"

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod";
import { priceJob, type PriceBreak } from "@/lib/pricing"

import { Form, FormField, FormControl, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Dropzone } from "../components/Dropzone"

import { getImageMetadata, type ImageMetadata } from "@/lib/getImageMetadata";
import { actionToast } from "@/hooks/use-toast"
import { adminOrderFormSchema, PAYMENT_METHODS } from "../schema/adminOrderSchema";
import { createAdminOrderAction } from "../actions/create-admin-order"

import { Protest_Strike } from "next/font/google"
const protestFont = Protest_Strike({
    subsets: ["latin"],
    weight: "400",
})

type Product = {
    id: string;
    product: string;
    setupFeeCents: number;
    minOrderCents: number;
    breaks: PriceBreak[];
    shapes: { id: string; shape: string; wasteMultiplier: number; feeCents: number }[];
    materials: {
        id: string;
        material: string;
        img: string;
        price: number;
        ratePerSqFtCents: number;
        finishes: { id: string; finish: string; adjPerSqFtCents: number }[];
    }[];
    sizes: { id: string; size: string; widthIn: number; heightIn: number }[];
    quantities: { id: string; quantity: string }[];
};

type Customer = { id: string; name: string; email: string }

const inputClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"

export function CustomStickerForm({
    products,
    customers,
}: {
    products: Product[]
    customers: Customer[]
}) {
    const router = useRouter()

    const form = useForm<z.input<typeof adminOrderFormSchema>, any, z.output<typeof adminOrderFormSchema>>({
        resolver: zodResolver(adminOrderFormSchema),
        defaultValues: {
            product: "",
            shape: "",
            material: "",
            finish: "",
            size: "",
            quantity: "",
            image: null,
            customerMode: "account",
            customerId: "",
            walkInName: "",
            walkInEmail: "",
            walkInPhone: "",
            paymentMode: "paid",
            paymentMethod: "",
            paymentReference: "",
            dueDate: "",
            compReason: "",
            fulfillment: "ship",
            shipName: "",
            shipLine1: "",
            shipLine2: "",
            shipCity: "",
            shipState: "",
            shipZip: "",
        },
    })

    const selectedProductId = form.watch("product")
    const selectedMaterialId = form.watch("material")
    const shapeValue = form.watch("shape")
    const finishValue = form.watch("finish")
    const sizeValue = form.watch("size")
    const quantityValue = form.watch("quantity")

    const customerMode = form.watch("customerMode")
    const customerId = form.watch("customerId")
    const walkInName = form.watch("walkInName")
    const paymentMode = form.watch("paymentMode")
    const paymentMethod = form.watch("paymentMethod")
    const dueDate = form.watch("dueDate")
    const compReason = form.watch("compReason")
    const fulfillment = form.watch("fulfillment")
    const shipLine1 = form.watch("shipLine1")
    const shipCity = form.watch("shipCity")
    const shipState = form.watch("shipState")
    const shipZip = form.watch("shipZip")

    // Every material across all products, so the Material dropdown works before a product is picked
    const allMaterials = useMemo(() => {
        const seen = new Map<string, Product["materials"][number]>()
        for (const product of products) {
            for (const material of product.materials) {
                if (!seen.has(material.id)) seen.set(material.id, material)
            }
        }
        return [...seen.values()]
    }, [products])

    const selectedProduct = products.find((p) => p.id === selectedProductId) ?? null
    // Once a product is picked, only the materials it offers are listed
    const materialOptions = selectedProduct ? selectedProduct.materials : allMaterials
    const selectedMaterial = allMaterials.find((m) => m.id === selectedMaterialId) ?? null

    // Live price preview. The server recomputes this when the order is created; this number is display only.
    const quote = useMemo(() => {
        if (!selectedProduct || !selectedMaterial) return null
        if (!selectedProduct.materials.some((m) => m.id === selectedMaterial.id)) return null
        const shape = selectedProduct.shapes.find((s) => s.shape === shapeValue)
        const finish = selectedMaterial.finishes.find((f) => f.finish === finishValue)
        const size = selectedProduct.sizes.find((s) => s.size === sizeValue)
        const quantity = Number(quantityValue)

        if (!shape || !finish || !size || !quantity) return null

        return priceJob({
            ratePerSqFtCents: selectedMaterial.ratePerSqFtCents,
            finishAdjPerSqFtCents: finish.adjPerSqFtCents,
            widthIn: size.widthIn,
            heightIn: size.heightIn,
            wasteMultiplier: shape.wasteMultiplier,
            shapeFeeCents: shape.feeCents,
            quantity,
            breaks: selectedProduct.breaks,
            setupFeeCents: selectedProduct.setupFeeCents,
            minOrderCents: selectedProduct.minOrderCents,
        })
    }, [selectedProduct, selectedMaterial, shapeValue, finishValue, sizeValue, quantityValue])

    const image = form.watch("image")
    const [imageMeta, setImageMeta] = useState<ImageMetadata | null>(null)
    const [submitError, setSubmitError] = useState<string | null>(null)

    // Every input must be filled in before the order can be created
    const missing = [
        !selectedProductId && "product",
        !shapeValue && "shape",
        !selectedMaterialId && "material",
        !finishValue && "finish",
        !sizeValue && "size",
        !quantityValue && "quantity",
        !image && "artwork",
        customerMode === "account" && !customerId && "customer",
        customerMode === "walkin" && walkInName.trim().length < 2 && "customer name",
        paymentMode === "paid" && !paymentMethod && "payment method",
        paymentMode === "later" && !dueDate && "due date",
        fulfillment === "ship" && shipLine1.trim().length < 3 && "street address",
        fulfillment === "ship" && shipCity.trim().length < 2 && "city",
        fulfillment === "ship" && !/^[A-Za-z]{2}$/.test(shipState.trim()) && "state",
        fulfillment === "ship" && !/^\d{5}(-\d{4})?$/.test(shipZip.trim()) && "ZIP code",
        paymentMode === "comp" && compReason.trim().length < 3 && "reason for no charge",
    ].filter((name): name is string => Boolean(name))

    useEffect(() => {
        if (!image) {
            setImageMeta(null)
            return
        }
        let cancelled = false
        getImageMetadata(image).then((meta) => {
            if (!cancelled) setImageMeta(meta)
        })
        return () => { cancelled = true }
    }, [image])

    useEffect(() => {
        form.resetField("shape")
        form.resetField("size")
        form.resetField("quantity")

        // Keep a material that was picked first, unless the new product doesn't offer it
        const product = products.find((p) => p.id === selectedProductId)
        const chosen = form.getValues("material")
        if (product && chosen && !product.materials.some((m) => m.id === chosen)) {
            form.resetField("material")
        }
    }, [form, products, selectedProductId])

    useEffect(() => {
        form.resetField("finish")
    }, [form, selectedMaterialId])

    async function onSubmit(values: z.output<typeof adminOrderFormSchema>) {
        setSubmitError(null)

        const { image: file, ...fields } = values
        const body = new FormData()
        body.append("image", file)
        body.append("payload", JSON.stringify(fields))
        body.append("imageMetadata", JSON.stringify(imageMeta ?? null))

        const result = await createAdminOrderAction(body)

        if (result.error) {
            for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
                const message = messages?.[0]
                if (message) form.setError(field as any, { message })
            }
            setSubmitError(result.message)
            actionToast({ actionData: result })
            return
        }

        actionToast({ actionData: result })
        router.push(result.redirectUrl ?? "/admin/job-orders")
        router.refresh()
    }

    return (
        <main className="min-h-full bg-slate-400 p-4 sm:p-6">
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="mx-auto flex w-full max-w-3xl flex-col gap-4">
                    <div
                        id="form-header"
                        className={`flex h-16 shrink-0 items-center justify-center rounded-xl bg-gray-500 text-center text-2xl text-white ${protestFont.className}`}
                    >
                        <h3>New order</h3>
                    </div>

                    {/* Artwork */}
                    <section id="dropzone-container" className="rounded-xl bg-slate-200 p-4">
                        <FormField control={form.control} name="image" render={({ field }) => (
                            <FormItem>
                                <FormLabel>Artwork</FormLabel>
                                <Dropzone value={field.value} onChange={field.onChange} meta={imageMeta} />
                                <FormMessage />
                            </FormItem>
                        )} />
                    </section>

                    {/* Details: as many columns as fit, and one on a narrow panel */}
                    <section
                        id="sticker-form"
                        className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4 rounded-xl bg-slate-200 p-4"
                    >
                        {/* Product Select */}
                        <FormField control={form.control} name="product" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Product</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a product" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {products.map((item) => (
                                            <SelectItem key={item.id} value={item.id}>{item.product}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />

                        {/* Shape */}
                        <FormField control={form.control} name="shape" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Shape</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={!selectedProduct}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a shape" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {selectedProduct?.shapes.map((item) => (
                                            <SelectItem key={item.id} value={item.shape}>{item.shape}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />

                        {/* Material: a standard dropdown that doesn't wait for a product */}
                        <FormField control={form.control} name="material" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Material</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a material" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {materialOptions.map((item) => (
                                            <SelectItem key={item.id} value={item.id}>{item.material}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />

                        {/* Finish */}
                        <FormField control={form.control} name="finish" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Finish</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={!selectedMaterial}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a finish" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {selectedMaterial?.finishes.map((item) => (
                                            <SelectItem key={item.id} value={item.finish}>{item.finish}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />

                        {/* Size */}
                        <FormField control={form.control} name="size" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Size</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={!selectedProduct}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a size" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {selectedProduct?.sizes.map((item) => (
                                            <SelectItem key={item.id} value={item.size}>{item.size}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />

                        {/* Quantity */}
                        <FormField control={form.control} name="quantity" render={({ field }) => (
                            <FormItem className="min-w-0">
                                <FormLabel>Quantity</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={!selectedProduct}>
                                    <FormControl>
                                        <SelectTrigger><SelectValue placeholder="Select a quantity" /></SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="bg-white">
                                        {selectedProduct?.quantities.map((item) => (
                                            <SelectItem key={item.id} value={item.quantity}>{item.quantity}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </section>

                    {/* Customer */}
                    <section id="customer" className="flex flex-col gap-4 rounded-xl bg-slate-200 p-4">
                        <h4 className="text-sm font-semibold">Customer</h4>

                        <div className="flex flex-wrap gap-2" role="group" aria-label="Who is this order for?">
                            <Button
                                type="button"
                                variant={customerMode === "account" ? "default" : "outline"}
                                onClick={() => form.setValue("customerMode", "account")}
                            >
                                Existing account
                            </Button>
                            <Button
                                type="button"
                                variant={customerMode === "walkin" ? "default" : "outline"}
                                onClick={() => form.setValue("customerMode", "walkin")}
                            >
                                Walk-in
                            </Button>
                        </div>

                        {customerMode === "account" ? (
                            <FormField control={form.control} name="customerId" render={({ field }) => (
                                <FormItem className="min-w-0">
                                    <FormLabel>Account</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger><SelectValue placeholder="Select the customer" /></SelectTrigger>
                                        </FormControl>
                                        <SelectContent className="bg-white">
                                            {customers.map((item) => (
                                                <SelectItem key={item.id} value={item.id}>
                                                    {item.name} · {item.email}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        ) : (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                                <FormField control={form.control} name="walkInName" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Name</FormLabel>
                                        <FormControl><input className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="walkInEmail" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Email (optional)</FormLabel>
                                        <FormControl><input type="email" className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="walkInPhone" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Phone (optional)</FormLabel>
                                        <FormControl><input type="tel" className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                        )}
                    </section>

                    {/* Delivery */}
                    <section id="delivery" className="flex flex-col gap-4 rounded-xl bg-slate-200 p-4">
                        <h4 className="text-sm font-semibold">Delivery</h4>

                        <div className="flex flex-wrap gap-2" role="group" aria-label="How does the order leave the shop?">
                            <Button
                                type="button"
                                variant={fulfillment === "ship" ? "default" : "outline"}
                                onClick={() => form.setValue("fulfillment", "ship")}
                            >
                                Ship
                            </Button>
                            <Button
                                type="button"
                                variant={fulfillment === "pickup" ? "default" : "outline"}
                                onClick={() => form.setValue("fulfillment", "pickup")}
                            >
                                Pickup
                            </Button>
                        </div>

                        {fulfillment === "ship" ? (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                                <FormField control={form.control} name="shipName" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Ship to name (optional)</FormLabel>
                                        <FormControl><input className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <p className="text-xs text-gray-600">Uses the customer's name if left blank.</p>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipLine1" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Street address</FormLabel>
                                        <FormControl><input className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipLine2" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Apartment, suite, etc. (optional)</FormLabel>
                                        <FormControl><input className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipCity" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>City</FormLabel>
                                        <FormControl><input className={inputClass} autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipState" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>State</FormLabel>
                                        <FormControl>
                                            <input className={`${inputClass} uppercase`} maxLength={2} placeholder="CA" autoComplete="off" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipZip" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>ZIP code</FormLabel>
                                        <FormControl><input className={inputClass} inputMode="numeric" autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                        ) : (
                            <p className="text-sm text-gray-600">Pickup: no address needed. The customer collects the order at the shop.</p>
                        )}
                    </section>

                    {/* Payment */}
                    <section id="payment" className="flex flex-col gap-4 rounded-xl bg-slate-200 p-4">
                        <h4 className="text-sm font-semibold">Payment</h4>

                        <div className="flex flex-wrap gap-2" role="group" aria-label="How is this order paid?">
                            <Button
                                type="button"
                                variant={paymentMode === "paid" ? "default" : "outline"}
                                onClick={() => form.setValue("paymentMode", "paid")}
                            >
                                Paid now
                            </Button>
                            <Button
                                type="button"
                                variant={paymentMode === "later" ? "default" : "outline"}
                                onClick={() => form.setValue("paymentMode", "later")}
                            >
                                Pay later
                            </Button>
                            <Button
                                type="button"
                                variant={paymentMode === "comp" ? "default" : "outline"}
                                onClick={() => form.setValue("paymentMode", "comp")}
                            >
                                No charge
                            </Button>
                        </div>

                        {paymentMode === "paid" ? (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
                                <FormField control={form.control} name="paymentMethod" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>How was it paid?</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger><SelectValue placeholder="Select a method" /></SelectTrigger>
                                            </FormControl>
                                            <SelectContent className="bg-white">
                                                {PAYMENT_METHODS.map((item) => (
                                                    <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="paymentReference" render={({ field }) => (
                                    <FormItem className="min-w-0">
                                        <FormLabel>Reference (optional)</FormLabel>
                                        <FormControl><input className={inputClass} placeholder="Check number, receipt..." autoComplete="off" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                        ) : null}

                        {paymentMode === "later" ? (
                            <FormField control={form.control} name="dueDate" render={({ field }) => (
                                <FormItem className="min-w-0 sm:max-w-xs">
                                    <FormLabel>Payment due</FormLabel>
                                    <FormControl><input type="date" className={inputClass} {...field} /></FormControl>
                                    <p className="text-xs text-gray-600">
                                        The jobs start right away. Mark the order paid when the money arrives.
                                    </p>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        ) : null}

                        {paymentMode === "comp" ? (
                            <FormField control={form.control} name="compReason" render={({ field }) => (
                                <FormItem className="min-w-0">
                                    <FormLabel>Why is there no charge?</FormLabel>
                                    <FormControl>
                                        <textarea
                                            rows={2}
                                            maxLength={300}
                                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        ) : null}
                    </section>

                    {/* Price and Create */}
                    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-200 p-4">
                        <div>
                            <span className="text-sm font-medium text-gray-600">Price</span>
                            {quote ? (
                                <div>
                                    <span className="text-2xl font-bold text-amber-500">
                                        ${((paymentMode === "comp" ? 0 : quote.totalCents) / 100).toFixed(2)}
                                    </span>
                                    <p className="text-xs text-gray-500">
                                        {paymentMode === "comp"
                                            ? `No charge. It would be $${(quote.totalCents / 100).toFixed(2)}.`
                                            : `$${(quote.eachCents / 100).toFixed(2)} each${quote.minApplied ? " · minimum order applied" : ""}`}
                                    </p>
                                </div>
                            ) : selectedMaterial ? (
                                <p className="text-sm text-gray-500">
                                    from ${selectedMaterial.price.toFixed(2)} / sq ft
                                </p>
                            ) : (
                                <p className="text-sm text-gray-400">Select a material</p>
                            )}
                        </div>

                        <div className="flex flex-col items-end gap-1">
                            <Button type="submit" disabled={missing.length > 0 || form.formState.isSubmitting}>
                                {form.formState.isSubmitting ? "Creating..." : "Create order"}
                            </Button>
                            {missing.length > 0 && (
                                <p className="max-w-xs text-right text-xs text-gray-500">
                                    Still needed: {missing.join(", ")}
                                </p>
                            )}
                            {submitError && <p className="max-w-xs text-right text-sm text-red-600">{submitError}</p>}
                        </div>
                    </section>
                </form>
            </Form>
        </main>
    )
}
