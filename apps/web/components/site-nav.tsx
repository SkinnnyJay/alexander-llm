import Link from "next/link"

const link =
  "text-sm font-medium text-zinc-400 transition-colors hover:text-amber-400 data-[active=true]:text-zinc-100"

export function SiteNav({ current }: { current: "dashboard" | "vault" | "research" }) {
  return (
    <nav className="flex items-center gap-6" aria-label="Primary">
      <Link href="/" className={link} data-active={current === "dashboard"}>
        Dashboard
      </Link>
      <Link href="/vault" className={link} data-active={current === "vault"}>
        Vault
      </Link>
      <Link href="/research" className={link} data-active={current === "research"}>
        Research
      </Link>
    </nav>
  )
}
