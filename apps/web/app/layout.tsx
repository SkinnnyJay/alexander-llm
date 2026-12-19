import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import "react-activity-calendar/tooltips.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "Compendium",
  description: "Local git-backed vault dashboard",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const isPublic = process.env.COMP_PUBLIC_MODE === "1"
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <header className="flex justify-end bg-zinc-950 px-4 pt-2">
          <span className="rounded bg-yellow-200 px-2 py-0.5 text-xs font-medium text-yellow-900 select-none">
            {isPublic ? "public" : "local-only"}
          </span>
        </header>
        {children}
      </body>
    </html>
  )
}
