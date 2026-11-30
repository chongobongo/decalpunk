// Vendors Detail Page / Admin

import { Protest_Strike } from "next/font/google"

const protestFont = Protest_Strike({
  subsets: ["latin"],
  weight: "400",
})

export default function VendorsPageAdmin() {
  return (
      <main className="h-screen relative flex min-h-0 flex-1 flex-col bg-stone-100">
        <h3 id="header" className={`${protestFont.className} mt-60 text-4xl text-center hidden lg:block`}>
            Vendor's Index / Admin</h3>
            <p className="text-center mt-5">Whatever is decided for vendor Index</p>
      </main>
  );
}