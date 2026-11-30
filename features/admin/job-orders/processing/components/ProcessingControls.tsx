"use client"

// features/admin/job-orders/processing/components/ProcessingControls.tsx
// The stage buttons on the processing page: print, finish, QC, hold, reprint.

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { actionToast } from "@/hooks/use-toast"
import {
    advanceStageAction,
    failQcAction,
    holdItemAction,
    passQcAction,
    restartPrintAction,
    resumeItemAction,
} from "../actions/stage-actions"

const STAGES = ["queued", "printing", "printed", "finishing", "qc", "done"] as const
type Stage = (typeof STAGES)[number]
type Status = Stage | "on_hold" | "reprint"

const LABEL: Record<Status, string> = {
    queued: "Queued",
    printing: "Printing",
    printed: "Printed",
    finishing: "Finishing",
    qc: "QC",
    done: "Done",
    on_hold: "On hold",
    reprint: "Reprint",
}

// The button that moves an item to its next stage
const NEXT_LABEL: Partial<Record<Status, string>> = {
    queued: "Start printing",
    printing: "Mark printed",
    printed: "Start finishing",
    finishing: "Send to QC",
}

const inputClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"

type Result = { error: boolean; message: string }

export function ProcessingControls({
    itemId,
    status,
    quantity,
    quantityProduced,
    holdReason,
}: {
    itemId: string
    status: Status
    quantity: number
    quantityProduced: number | null
    holdReason: string | null
}) {
    const router = useRouter()
    const [pending, startTransition] = useTransition()
    const [mode, setMode] = useState<"hold" | "fail" | null>(null)
    const [reason, setReason] = useState("")
    const [produced, setProduced] = useState(String(quantity))

    function run(action: () => Promise<Result>) {
        startTransition(async () => {
            const result = await action()
            actionToast({ actionData: result })
            if (!result.error) {
                setMode(null)
                setReason("")
                router.refresh()
            }
        })
    }

    const currentIndex = STAGES.indexOf(status as Stage)
    const canHold = status === "queued" || status === "printing" || status === "printed" || status === "finishing" || status === "qc"

    return (
        <section className="flex flex-col gap-4 rounded-lg border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Stage</h2>
                <ol className="flex flex-wrap gap-1.5">
                    {STAGES.map((stage, index) => {
                        const reached = currentIndex >= 0 && index < currentIndex
                        const current = index === currentIndex
                        return (
                            <li
                                key={stage}
                                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                    current
                                        ? "bg-slate-900 text-white"
                                        : reached
                                          ? "bg-green-100 text-green-800"
                                          : "bg-slate-100 text-slate-500"
                                }`}
                            >
                                {LABEL[stage]}
                            </li>
                        )
                    })}
                </ol>
            </div>

            {status === "on_hold" || status === "reprint" ? (
                <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">
                    {status === "on_hold" ? "On hold" : "Needs a reprint"}
                    {holdReason ? `: ${holdReason}` : ""}
                </p>
            ) : null}

            {/* Actions for the current stage */}
            <div className="flex flex-wrap items-center gap-3">
                {NEXT_LABEL[status] ? (
                    <Button type="button" disabled={pending} onClick={() => run(() => advanceStageAction(itemId))}>
                        {NEXT_LABEL[status]}
                    </Button>
                ) : null}

                {status === "reprint" ? (
                    <Button type="button" disabled={pending} onClick={() => run(() => restartPrintAction(itemId))}>
                        Restart printing
                    </Button>
                ) : null}

                {status === "on_hold" ? (
                    <Button type="button" disabled={pending} onClick={() => run(() => resumeItemAction(itemId))}>
                        Resume
                    </Button>
                ) : null}

                {canHold && mode !== "hold" ? (
                    <Button type="button" variant="outline" disabled={pending} onClick={() => setMode("hold")}>
                        Put on hold
                    </Button>
                ) : null}
            </div>

            {/* QC: how many were made, then pass or send back */}
            {status === "qc" ? (
                <div className="flex flex-col gap-3 rounded-md border bg-slate-50 p-3">
                    <div className="flex flex-col gap-1.5 sm:max-w-xs">
                        <label htmlFor="produced" className="text-sm font-medium">
                            Quantity produced (ordered: {quantity})
                        </label>
                        <input
                            id="produced"
                            type="number"
                            min={1}
                            inputMode="numeric"
                            value={produced}
                            onChange={(e) => setProduced(e.target.value)}
                            className={inputClass}
                        />
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Button
                            type="button"
                            disabled={pending}
                            onClick={() => run(() => passQcAction(itemId, Number(produced)))}
                        >
                            Pass QC
                        </Button>
                        <Button type="button" variant="outline" disabled={pending} onClick={() => setMode("fail")}>
                            Fail QC, reprint
                        </Button>
                    </div>
                </div>
            ) : null}

            {status === "done" ? (
                <p className="text-sm text-muted-foreground">
                    Finished: {quantityProduced ?? "-"} produced. When every item in the job is done, close the job on
                    the Close tab.
                </p>
            ) : null}

            {/* A reason is required to hold an item or fail QC */}
            {mode ? (
                <div className="flex flex-col gap-2 rounded-md border bg-slate-50 p-3">
                    <label htmlFor="reason" className="text-sm font-medium">
                        {mode === "hold" ? "Why is it on hold?" : "What failed in QC?"}
                    </label>
                    <textarea
                        id="reason"
                        rows={2}
                        maxLength={300}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                    <div className="flex flex-wrap gap-3">
                        <Button
                            type="button"
                            disabled={pending}
                            onClick={() =>
                                run(() => (mode === "hold" ? holdItemAction(itemId, reason) : failQcAction(itemId, reason)))
                            }
                        >
                            {mode === "hold" ? "Confirm hold" : "Confirm reprint"}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={pending}
                            onClick={() => {
                                setMode(null)
                                setReason("")
                            }}
                        >
                            Cancel
                        </Button>
                    </div>
                </div>
            ) : null}
        </section>
    )
}
