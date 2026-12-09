import { ArrowRight, BookOpen, Bot, ShoppingCart } from "lucide-react";
import Link from "next/link";

const AUDIENCES = [
  {
    icon: ShoppingCart,
    title: "Build a storefront",
    text: "Third-party developers and agencies: catalog, cart quote, checkout and order tracking against the public API. No API key.",
    href: "/docs/getting-started",
    cta: "Getting started",
    lang: undefined,
  },
  {
    icon: Bot,
    title: "Use the MCP server",
    text: "Tenant developers and AI agents: let Claude, Cursor or VS Code read the real catalog and generate a storefront that works.",
    href: "/docs/mcp/overview",
    cta: "MCP guide",
    lang: undefined,
  },
  {
    icon: BookOpen,
    title: "Manual do lojista",
    text: "Guia em português para quem vende na plataforma: catálogo, pedidos, pagamentos, domínio e equipe.",
    href: "/manual",
    cta: "Abrir o manual",
    lang: "pt-BR",
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-14">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Build on Ponteguai</h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-400">
        Ponteguai is a multi-tenant platform: stores sell through a public storefront API, orders carry shipments, AI assistants can generate
        storefronts through an MCP server, and every store can have its own domain.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/docs/getting-started" className="inline-flex items-center gap-2 rounded-md bg-sky-700 px-4 py-2 font-medium text-white hover:bg-sky-800">
          Getting started <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/reference/public" className="rounded-md border border-slate-300 px-4 py-2 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
          Public API reference
        </Link>
      </div>
      <ul className="mt-12 grid gap-5 md:grid-cols-3">
        {AUDIENCES.map(({ icon: Icon, title, text, href, cta, lang }) => (
          <li key={title} lang={lang} className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
            <Icon className="h-6 w-6 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{text}</p>
            <Link href={href} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:underline dark:text-sky-400">
              {cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
