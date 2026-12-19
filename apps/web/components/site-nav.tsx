import Link from "next/link"

const link =
  "text-sm font-medium text-zinc-400 transition-colors hover:text-amber-400 data-[active=true]:text-zinc-100"

const ITEMS = [
  { key: "dashboard", href: "/", label: "Dashboard" },
  { key: "vault", href: "/vault", label: "Vault" },
  { key: "research", href: "/research", label: "Research" },
] as const

const CURRENT_PAGE = "page"

export function SiteNav({ current }: { current: (typeof ITEMS)[number]["key"] }) {
  return (
    <nav className="flex items-center gap-6" aria-label="Primary">
      {ITEMS.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={link}
          data-active={current === item.key}
          aria-current={current === item.key ? CURRENT_PAGE : undefined}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
