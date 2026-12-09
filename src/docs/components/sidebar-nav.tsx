"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavLink {
  href: string;
  title: string;
}

export interface NavGroup {
  title: string;
  links: NavLink[];
}

export function SidebarNav({ groups, onNavigate, label = "Documentation" }: { groups: NavGroup[]; onNavigate?: () => void; label?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="text-sm">
      {groups.map((group) => (
        <div key={group.title} className="mb-6">
          <h2 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{group.title}</h2>
          <ul className="space-y-0.5">
            {group.links.map((link) => {
              const current = pathname === link.href;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={clsx(
                      "flex items-center justify-between rounded-md px-2 py-1.5",
                      current
                        ? "bg-sky-50 font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                    )}
                  >
                    {link.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
