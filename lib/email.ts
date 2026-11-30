// lib/email.ts
// Sends email through Resend's HTTP API, so no extra package is needed.
// Needs two environment variables: RESEND_API_KEY and EMAIL_FROM
// (for example: Decal Punk <orders@decalpunk.com>, on a domain verified in Resend).
// A failed or missing email never throws: callers decide what to tell the user.

type EmailInput = {
    to: string
    subject: string
    html: string
    text: string
}

export async function sendEmail(input: EmailInput): Promise<{ sent: boolean; reason?: string }> {
    const apiKey = process.env.RESEND_API_KEY
    const from = process.env.EMAIL_FROM

    if (!apiKey || !from) {
        console.warn("Email not sent: RESEND_API_KEY or EMAIL_FROM is not set.")
        return { sent: false, reason: "Email is not set up yet." }
    }

    try {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from,
                to: [input.to],
                subject: input.subject,
                html: input.html,
                text: input.text,
            }),
        })

        if (!response.ok) {
            console.error("Email provider error:", response.status, await response.text())
            return { sent: false, reason: `The email provider returned ${response.status}.` }
        }
        return { sent: true }
    } catch (error) {
        console.error("Email request failed:", error)
        return { sent: false, reason: "Could not reach the email provider." }
    }
}
