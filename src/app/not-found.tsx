import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Loja não encontrada",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-gray-600">Erro 404</p>
      <h1 className="mt-2 text-3xl font-bold">Loja não encontrada</h1>
      <p className="mt-3 text-gray-600">
        O endereço pode estar incorreto ou a loja não está disponível no momento. Confira o link que você recebeu e tente
        novamente.
      </p>
    </main>
  );
}
