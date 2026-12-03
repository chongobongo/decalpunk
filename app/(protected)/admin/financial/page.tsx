// Financial Index
// app\(protected)\admin\financial\page.tsx

import { Protest_Strike } from "next/font/google"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

export default function FinancialPage() {
  return (
    // flex-1 makes the stone grow to the bottom of the screen. The block inside keeps the headline where it is.
    <main className="flex flex-1 flex-col bg-stone-100">
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1
          id="header"
          className={`${protestFont.className} text-4xl sm:text-5xl lg:text-6xl`}
        >
          Financial Index
        </h1>
        <p className="max-w-md text-lg sm:text-xl">
          Displays Stripe stats and other banking.
        </p>
      </div>
    </main>
  )
}
