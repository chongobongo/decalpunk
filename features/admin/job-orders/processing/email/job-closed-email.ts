// features/admin/job-orders/processing/email/job-closed-email.ts
// The email a customer gets when a job is closed: shipped, or ready for pickup.

import { sendEmail } from "@/lib/email"

type EmailItem = {
    product: string | null
    shape: string | null
    size: string | null
    produced: number | null
}

export type JobClosedEmail = {
    to: string
    customerName: string
    orderNumber: number
    jobTitle: string
    method: "ship" | "pickup"
    carrier?: string | null
    trackingNumber?: string | null
    pickupDate?: string | null // YYYY-MM-DD
    items: EmailItem[]
}

const escapeHtml = (value: string) =>
    value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")

function formatPickupDate(value: string) {
    const [year, month, day] = value.split("-").map(Number)
    if (!year || !month || !day) return value
    return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
    })
}

function itemLine(item: EmailItem) {
    const name = [item.product, item.shape, item.size].filter(Boolean).join(" · ") || "Sticker"
    return item.produced != null ? `${name} (qty ${item.produced})` : name
}

export async function sendJobClosedEmail(details: JobClosedEmail) {
    const firstName = details.customerName.trim().split(/\s+/)[0] || "there"
    const shipped = details.method === "ship"

    const subject = shipped
        ? `Your Decal Punk order #${details.orderNumber} has shipped`
        : `Your Decal Punk order #${details.orderNumber} is ready for pickup`

    const headline = shipped ? "Your order is on its way." : "Your order is ready for pickup."

    const detailLines: string[] = []
    if (shipped) {
        if (details.carrier) detailLines.push(`Carrier: ${details.carrier}`)
        if (details.trackingNumber) detailLines.push(`Tracking number: ${details.trackingNumber}`)
    } else if (details.pickupDate) {
        detailLines.push(`Pickup date: ${formatPickupDate(details.pickupDate)}`)
    }

    const lines = details.items.map(itemLine)

    const text = [
        `Hi ${firstName},`,
        "",
        headline,
        `Order #${details.orderNumber}: ${details.jobTitle}`,
        "",
        ...lines.map((line) => `- ${line}`),
        "",
        ...detailLines,
        "",
        "Thank you for ordering from Decal Punk.",
    ].join("\n")

    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
  <p>Hi ${escapeHtml(firstName)},</p>
  <h2 style="margin:16px 0 4px;">${escapeHtml(headline)}</h2>
  <p style="margin:0 0 16px;color:#475569;">Order #${details.orderNumber}: ${escapeHtml(details.jobTitle)}</p>
  <ul style="padding-left:20px;">
    ${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
  </ul>
  ${detailLines.map((line) => `<p style="margin:4px 0;"><strong>${escapeHtml(line)}</strong></p>`).join("")}
  <p style="margin-top:24px;">Thank you for ordering from Decal Punk.</p>
</div>`

    return sendEmail({ to: details.to, subject, html, text })
}
