"use client"

// features/admin/job-orders/processing/components/CloseJobForms.tsx
// The close form (ship or pickup) and the reopen form.

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { actionToast } from "@/hooks/use-toast"
import { closeJobAction, reopenJobAction } from "../actions/close-job-actions"

const inputClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
const labelClass = "text-sm font-medium"

export function CloseJobForm({
    jobOrderId,
    hasCustomer,
    blockedReason,
    addressLines = null,
    defaultMethod = "ship",
}: {
    jobOrderId: string
    hasCustomer: boolean // a customer email is on file, so we can notify them
    blockedReason?: string | null
    addressLines?: string[] | null // the ship-to address, or null when there is none on file
    defaultMethod?: "ship" | "pickup" // which one the form starts on: the order's own choice
}) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    const [method, setMethod] = useState<"ship" | "pickup">(defaultMethod)
    const [carrier, setCarrier] = useState("")
    const [trackingNumber, setTrackingNumber] = useState("")
    const [pickupDate, setPickupDate] = useState("")
    const [notes, setNotes] = useState("")
    const [notify, setNotify] = useState(hasCustomer)
    const [bypass, setBypass] = useState(false)
    const [bypassReason, setBypassReason] = useState("")

    // A job that ships needs an address, or a reason it is being closed without one
    const noAddress = method === "ship" && !addressLines
    const missingReason = noAddress && (!bypass || bypassReason.trim().length < 3)

    function submit(event: FormEvent) {
        event.preventDefault()
        const shared = { notes, notifyCustomer: notify && hasCustomer }
        const payload =
            method === "ship"
                ? {
                      method,
                      carrier,
                      trackingNumber,
                      addressBypassReason: noAddress && bypass ? bypassReason : "",
                      ...shared,
                  }
                : { method, pickupDate, ...shared }

        startTransition(async () => {
            const result = await closeJobAction(jobOrderId, payload)
            actionToast({ actionData: result })
            if (!result.error) router.refresh()
        })
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex gap-2" role="group" aria-label="How does this job leave the shop?">
                <Button
                    type="button"
                    variant={method === "ship" ? "default" : "outline"}
                    onClick={() => setMethod("ship")}
                >
                    Ship
                </Button>
                <Button
                    type="button"
                    variant={method === "pickup" ? "default" : "outline"}
                    onClick={() => setMethod("pickup")}
                >
                    Pickup
                </Button>
            </div>

            {method === "ship" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={`carrier-${jobOrderId}`} className={labelClass}>
                            Carrier
                        </label>
                        <input
                            id={`carrier-${jobOrderId}`}
                            list={`carriers-${jobOrderId}`}
                            value={carrier}
                            onChange={(e) => setCarrier(e.target.value)}
                            className={inputClass}
                            autoComplete="off"
                        />
                        <datalist id={`carriers-${jobOrderId}`}>
                            <option value="UPS" />
                            <option value="USPS" />
                            <option value="FedEx" />
                            <option value="DHL" />
                        </datalist>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label htmlFor={`tracking-${jobOrderId}`} className={labelClass}>
                            Tracking number
                        </label>
                        <input
                            id={`tracking-${jobOrderId}`}
                            value={trackingNumber}
                            onChange={(e) => setTrackingNumber(e.target.value)}
                            className={inputClass}
                            autoComplete="off"
                        />
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-1.5 sm:max-w-xs">
                    <label htmlFor={`pickup-${jobOrderId}`} className={labelClass}>
                        Pickup date
                    </label>
                    <input
                        id={`pickup-${jobOrderId}`}
                        type="date"
                        value={pickupDate}
                        onChange={(e) => setPickupDate(e.target.value)}
                        className={inputClass}
                    />
                </div>
            )}

            {/* Where it ships, or a way past a missing address */}
            {method === "ship" ? (
                addressLines ? (
                    <div className="rounded-md border bg-slate-50 p-3 text-sm">
                        <p className="font-medium">Ships to</p>
                        <address className="mt-1 not-italic">
                            {addressLines.map((line, index) => (
                                <span key={index} className="block">
                                    {line}
                                </span>
                            ))}
                        </address>
                    </div>
                ) : (
                    <div className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                        <p className="font-medium">No shipping address is on file for this job.</p>
                        <p>Add one before shipping. Or close it anyway, and say why.</p>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={bypass} onChange={(e) => setBypass(e.target.checked)} />
                            Close without an address
                        </label>
                        {bypass ? (
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor={`bypass-${jobOrderId}`} className={labelClass}>
                                    Why is it being closed without an address?
                                </label>
                                <input
                                    id={`bypass-${jobOrderId}`}
                                    value={bypassReason}
                                    onChange={(e) => setBypassReason(e.target.value)}
                                    maxLength={300}
                                    className={inputClass}
                                    autoComplete="off"
                                />
                            </div>
                        ) : null}
                    </div>
                )
            ) : null}

            <div className="flex flex-col gap-1.5">
                <label htmlFor={`notes-${jobOrderId}`} className={labelClass}>
                    Notes (optional)
                </label>
                <textarea
                    id={`notes-${jobOrderId}`}
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
            </div>

            <label className="flex items-center gap-2 text-sm">
                <input
                    type="checkbox"
                    checked={notify && hasCustomer}
                    disabled={!hasCustomer}
                    onChange={(e) => setNotify(e.target.checked)}
                />
                {hasCustomer
                    ? "Email the customer that this is shipped or ready"
                    : "No customer email on file, so no email will be sent"}
            </label>

            {blockedReason ? <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{blockedReason}</p> : null}

            <div>
                <Button type="submit" disabled={pending || Boolean(blockedReason) || missingReason}>
                    {pending ? "Closing..." : "Close job"}
                </Button>
            </div>
        </form>
    )
}

export function ReopenJobForm({ jobOrderId }: { jobOrderId: string }) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    const [open, setOpen] = useState(false)
    const [reason, setReason] = useState("")

    function submit(event: FormEvent) {
        event.preventDefault()
        startTransition(async () => {
            const result = await reopenJobAction(jobOrderId, reason)
            actionToast({ actionData: result })
            if (!result.error) {
                setOpen(false)
                setReason("")
                router.refresh()
            }
        })
    }

    if (!open) {
        return (
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
                Reopen
            </Button>
        )
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-2 sm:max-w-sm">
            <label htmlFor={`reopen-${jobOrderId}`} className={labelClass}>
                Why is it being reopened?
            </label>
            <input
                id={`reopen-${jobOrderId}`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                className={inputClass}
            />
            <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={pending}>
                    {pending ? "Reopening..." : "Confirm reopen"}
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setOpen(false)}>
                    Cancel
                </Button>
            </div>
        </form>
    )
}
