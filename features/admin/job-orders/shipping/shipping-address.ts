// features/admin/job-orders/shipping/shipping-address.ts
// Small helpers for an order's shipping address. Plain functions, safe to use anywhere.

export type ShipTo = {
    fulfillment: "ship" | "pickup" | null
    name: string | null
    line1: string | null
    line2: string | null
    city: string | null
    state: string | null
    postalCode: string | null
    country: string | null
    phone: string | null
}

// Complete means a carrier could deliver to it
export function isCompleteAddress(address: Pick<ShipTo, "line1" | "city" | "state" | "postalCode">) {
    return Boolean(
        address.line1?.trim() && address.city?.trim() && address.state?.trim() && address.postalCode?.trim(),
    )
}

// The address as lines, the way it goes on a label. The phone number is shown separately.
export function addressLines(address: ShipTo): string[] {
    const cityLine = [[address.city, address.state].filter(Boolean).join(", "), address.postalCode]
        .filter(Boolean)
        .join(" ")

    return [
        address.name,
        address.line1,
        address.line2,
        cityLine,
        address.country && address.country !== "US" ? address.country : null,
    ].filter((line): line is string => Boolean(line && line.trim()))
}
