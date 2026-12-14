import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { httpsUrlOrNull } from "@/lib/api/schemas";
import { EXTERNAL_FRONTEND_HEADER } from "@/lib/tenancy/headers";

export const metadata: Metadata = {
  title: "Loja em outro endereço",
  robots: { index: false, follow: false },
};

/**
 * What a store with its own frontend shows here, on every address of the store (catalog, cart, checkout, order
 * tracking). Only the proxy reaches it, and it sets the header with the address to point to.
 */
export default async function ExternalFrontendPage() {
  const url = httpsUrlOrNull((await headers()).get(EXTERNAL_FRONTEND_HEADER));
  if (!url) notFound();

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-bold">Esta loja mudou de endereço</h1>
      <p className="mt-3 text-gray-600">Para ver os produtos e fazer pedidos, acesse o site da loja:</p>
      <a
        href={url}
        rel="noopener"
        className="mt-6 rounded-md bg-gray-900 px-5 py-3 text-sm font-semibold text-white hover:bg-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
      >
        Ir para a loja
      </a>
      <p className="mt-4 break-all text-sm text-gray-600">{new URL(url).host}</p>
    </main>
  );
}
