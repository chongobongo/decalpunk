// Jobs In Production, next to an item's processing page (right panel)
// app\(protected)\admin\job-orders\@orders\processing\[id]\page.tsx
// Keeps the list visible on /processing/<item id>, even after a reload.

import { InProductionList } from "@/features/admin/job-orders/processing/components/InProductionList"

export default function JobsInProductionPage() {
    return <InProductionList />
}
