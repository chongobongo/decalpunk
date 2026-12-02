// Printers List - the print queue
// app/(protected)/admin/printers/@list/(index)/page.tsx

import { PrintQueue } from "@/features/admin/printers/components/PrintQueue"

export const dynamic = "force-dynamic"

export default function PrintQueuePage() {
  return <PrintQueue />
}
