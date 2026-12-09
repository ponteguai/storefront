import Link from "next/link";
import { MobileNav } from "./mobile-nav";
import { SearchDialog } from "./search-dialog";
import type { NavGroup } from "./sidebar-nav";
import { ThemeToggle } from "./theme-toggle";

const TOP_LINKS = [
  { href: "/docs/getting-started", label: "Guides", lang: undefined },
  { href: "/reference/public", label: "Public API", lang: undefined },
  { href: "/docs/mcp/overview", label: "MCP", lang: undefined },
  { href: "/manual", label: "Manual do lojista", lang: "pt-BR" },
];

export function Header({ groups, manualGroups }: { groups: NavGroup[]; manualGroups: NavGroup[] }) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4">
        <MobileNav groups={groups} manualGroups={manualGroups} />
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sky-700 text-sm font-bold text-white" aria-hidden="true">
            P
          </span>
          <span>Ponteguai <span className="font-normal text-slate-500 dark:text-slate-400">Developers</span></span>
        </Link>
        <nav aria-label="Main" className="ml-6 hidden gap-1 lg:flex">
          {TOP_LINKS.map((link) => (
            <Link key={link.href} href={link.href} lang={link.lang} className="rounded-md px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <SearchDialog />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
