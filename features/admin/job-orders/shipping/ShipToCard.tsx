// features/admin/job-orders/shipping/ShipToCard.tsx
// Where an order ships, or that it is picked up. The address belongs to the order,
// so every item in the order shows the same card.

import { addressLines, isCompleteAddress, type ShipTo } from "./shipping-address"

export function ShipToCard({ shipTo }: { shipTo: ShipTo | null }) {
    return (
        <div className="w-full max-w-xl rounded-lg border bg-white p-4 text-sm">
            <p className="font-semibold">{shipTo?.fulfillment === "pickup" ? "Pickup" : "Ship to"}</p>

            {shipTo?.fulfillment === "pickup" ? (
                <p className="text-muted-foreground">The customer collects this order at the shop. No address needed.</p>
            ) : shipTo && isCompleteAddress(shipTo) ? (
                <>
                    <address className="mt-1 not-italic">
                        {addressLines(shipTo).map((line, index) => (
                            <span key={index} className="block">
                                {line}
                            </span>
                        ))}
                    </address>
                    {shipTo.phone ? <p className="mt-1 text-muted-foreground">Phone: {shipTo.phone}</p> : null}
                </>
            ) : (
                <p className="text-muted-foreground">No shipping address on file.</p>
            )}
        </div>
    )
}
