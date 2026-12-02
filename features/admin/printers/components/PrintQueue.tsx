// features/admin/printers/components/PrintQueue.tsx
// The print queue column. Shown by the Printers page, and next to a job's details.

import { Protest_Strike } from "next/font/google"

import { getCurrentUser } from "@/services/clerk"
import { getPrintQueue } from "@/features/admin/printers/db/get-print-queue"
import { PrintQueueTable } from "@/features/admin/printers/components/PrintQueueTable"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

export async function PrintQueue({ activeItemId }: { activeItemId?: string | null }) {
  const user = await getCurrentUser({ allData: true })
  if (user.userId == null || user.role !== "admin") {
    return (
      <main className="flex h-full w-[24rem] max-w-[40vw] items-center justify-center bg-amber-100 p-6">
        <p className="text-muted-foreground">Only an admin can see the print queue.</p>
      </main>
    )
  }

  const queue = await getPrintQueue()
  const waiting = queue.filter((item) => item.status === "queued").length
  const printing = queue.filter((item) => item.status === "printing").length
  const reprints = queue.filter((item) => item.status === "reprint").length

  return (
    // A fixed width keeps the column the same size whether or not anything is queued
    <main className="flex h-full min-h-0 w-[24rem] max-w-[40vw] flex-col gap-3 overflow-y-auto bg-amber-100 p-4">
      <header>
        <h1 className={`${protestFont.className} text-2xl`}>Print queue</h1>
        <p className="text-sm text-muted-foreground">
          {waiting} queued · {printing} printing · {reprints} reprint
        </p>
      </header>

      <PrintQueueTable items={queue} activeItemId={activeItemId} />
    </main>
  )
}
