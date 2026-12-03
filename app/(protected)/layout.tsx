// Admin Layout - Decal Punk
// app\(protected)\layout.tsx

import Link from "next/link"
import { SignInButton, UserButton, SignUpButton } from "@clerk/nextjs"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdownMenu"
import { Protest_Strike } from "next/font/google"
import HamburgerIcon from "@/features/navbar/components/HamburgerMenu"
import { getCurrentUser } from "@/services/clerk"
import { canAccessAdminPages } from "../permissions/general"
import { auth } from "@clerk/nextjs/server"
import DecalLogoRansom from "@/app/images/icons/decal-logo-ransom.png"
import Image from "next/image"

const protestFont = Protest_Strike({
    subsets: ["latin"],
    weight: "400",
})

async function ProtectedNavbar() {
    const user = await getCurrentUser({ allData: true })
    const isAdmin = canAccessAdminPages(user)
    const { userId } = await auth()

    return (
<header className="relative z-10 h-12 bg-black shadow">
  <nav className="mx-10 flex h-full flex-row items-center">

    {/* Logo */}
    <Link className="self-start font-bold tracking-wide text-white" href="/">
      <div id="logo" className="">
        <Image
          src={DecalLogoRansom}
          width={90}
          height={90}
          alt="Decal Punk Logo"
        />
      </div>
    </Link>

                {/* Desktop nav links */}
                <ul className={`hidden lg:flex flex-row gap-4 ml-20 text-amber-300 ${protestFont.className}`}>
                    {isAdmin && (
                        <li>
                            <Link href="/admin" className="hover:text-white transition-colors">
                                <h1 className="text-2xl">Admin</h1>
                            </Link>
                        </li>
                    )}
                </ul>

                {/* Hamburger - mobile only */}
                <div className="ml-auto lg:hidden">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="text-white focus:outline-none">
                                <HamburgerIcon />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-56" align="end">
                            <DropdownMenuLabel>Menu</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem>
                                <Link href="/stickers" className="w-full cursor-pointer">Stickers</Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem>
                                <Link href="/labels" className="w-full cursor-pointer">Labels</Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem>
                                <Link href="/materials" className="w-full cursor-pointer">Materials</Link>
                            </DropdownMenuItem>
                            {isAdmin && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem>
                                        <Link href="/admin" className="w-full cursor-pointer">Admin Panel</Link>
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Auth area */}
                <div className="hidden lg:flex text-xl justify-end items-center gap-4 ml-auto h-full">
                    <Link
                        className="text-white hover:bg-accent/10 flex items-center px-2"
                        href="/admin/job-orders">Job Orders
                    </Link>
                    <Link
                        className="text-white hover:bg-accent/10 flex items-center px-2"
                        href="/admin/printers">Printers
                    </Link>
                    <Link
                        className="text-white hover:bg-accent/10 flex items-center px-2"
                        href="/admin/materials">Materials
                    </Link>
                    <Link
                        className="text-white hover:bg-accent/10 flex items-center px-2"
                        href="/admin/vendors">Vendors
                    </Link>
                    {!userId ? (
                        <div className="flex gap-4">
                            <SignInButton />
                            <SignUpButton>
                                <button className="bg-[#6c47ff] text-white rounded-full font-medium text-sm sm:text-base h-10 sm:h-12 px-4 sm:px-5 cursor-pointer">
                                    Sign Up
                                </button>
                            </SignUpButton>
                        </div>
                    ) : (
                        <UserButton />
                    )}
                </div>

            </nav>
        </header>
    )
}

export default function ProtectedLayout({
    children,
}: Readonly<{
    children: React.ReactNode
}>) {
    return (
        // flex-1 lets the section fill the screen below the navbar, so a page can fill it with flex-1 too
        <section className="flex min-h-0 flex-1 flex-col">
            <ProtectedNavbar />
            {children}
        </section>
    )
}