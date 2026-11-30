// Data Cache

import { getGlobalTag, getIdTag } from "@/lib/dataCache";
import { revalidateTag, updateTag } from "next/cache"

export function getJobOrderListTag() {
    return getGlobalTag("job-order-list")
}

export function getJobOrderListIdTag(id: string) {
    return getIdTag("job-order-list", id)
}

export function revalidateJobOrderListCache(id: string) {
    revalidateTag(getJobOrderListTag(), "max")
    revalidateTag(getJobOrderListIdTag(id), "max")
}

// For route handlers such as the Stripe webhook, where updateTag is not available.
// Expires the cached job lists right away, so a paid order shows up on the next page load.
export function expireJobOrderListCache() {
    revalidateTag(getJobOrderListTag(), { expire: 0 })
}

export function updateJobOrderListCache(id: string) {
    updateTag(getJobOrderListTag())
    updateTag(getJobOrderListIdTag(id))
}