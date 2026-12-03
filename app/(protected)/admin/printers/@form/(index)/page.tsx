// Printers Index
// app\(protected)\admin\printers\@form\(index)\page.tsx

import { Protest_Strike } from "next/font/google"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

export default function PrintersPage() {
  return (
    // The stone fills the whole panel. The block inside keeps the headline where it was.
    <main className="min-h-full bg-stone-100">
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
        <h1
          id="header"
          className={`${protestFont.className} text-4xl sm:text-5xl lg:text-6xl`}
        >
          Printers Index
        </h1>
        <p className="max-w-md text-lg sm:text-xl">
          Displays printer stats.
        </p>
        <p className="text-sm text-slate-500">Coming soon.</p>
      </div>
    </main>
  )
}
