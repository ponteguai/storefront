"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { useStore } from "@/components/store/store-provider";

export default function StoreNotFound() {
  const { href } = useStore();
  return (
    <section className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-gray-600">Erro 404</p>
      <h1 className="mt-2 text-2xl font-bold text-gray-950">Página não encontrada</h1>
      <p className="mt-3 text-gray-600">Não encontramos o que você procurava. O produto pode ter saído do catálogo.</p>
      <Link href={href("/")} className={buttonClass({ className: "mt-6" })}>
        Ver produtos
      </Link>
    </section>
  );
}
