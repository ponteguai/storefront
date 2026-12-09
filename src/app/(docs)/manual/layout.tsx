import type { ReactNode } from "react";
import { SidebarNav } from "@/docs/components/sidebar-nav";
import { buildManualNavGroups } from "@/docs/lib/nav-groups";

// The developer docs are in English; the manual is pt-BR, so everything below is marked as such for screen readers
export default function ManualLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="pt-BR" className="mx-auto flex max-w-[90rem] gap-8 px-4">
      <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-64 shrink-0 overflow-y-auto py-8 pr-2 lg:block">
        <SidebarNav groups={buildManualNavGroups()} label="Manual do lojista" />
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
