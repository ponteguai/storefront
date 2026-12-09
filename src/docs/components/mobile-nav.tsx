"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { SidebarNav, type NavGroup } from "./sidebar-nav";

/** Navigation drawer for small screens, built on <dialog> (focus trap, Esc to close). Shows the manual's menu on /manual pages. */
export function MobileNav({ groups, manualGroups }: { groups: NavGroup[]; manualGroups: NavGroup[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const inManual = pathname.startsWith("/manual");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const close = (event: MouseEvent) => {
      if (event.target === element) element.close();
    };
    element.addEventListener("click", close);
    return () => element.removeEventListener("click", close);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-label="Navigation"
        className="m-0 h-full max-h-none w-80 max-w-[85vw] bg-white p-4 text-slate-900 backdrop:bg-black/40 dark:bg-slate-950 dark:text-slate-100"
      >
        <div className="mb-4 flex items-center justify-between">
          <Link
            href={inManual ? "/docs/getting-started" : "/manual"}
            onClick={() => dialog.current?.close()}
            lang={inManual ? "en" : "pt-BR"}
            className="text-sm font-medium text-sky-700 underline dark:text-sky-400"
          >
            {inManual ? "Developer docs (English)" : "Manual do lojista (português)"}
          </Link>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {inManual ? (
          <div lang="pt-BR">
            <SidebarNav groups={manualGroups} label="Manual do lojista" onNavigate={() => dialog.current?.close()} />
          </div>
        ) : (
          <SidebarNav groups={groups} onNavigate={() => dialog.current?.close()} />
        )}
      </dialog>
    </>
  );
}
