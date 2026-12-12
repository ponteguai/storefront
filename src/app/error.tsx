"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-bold">Algo deu errado</h1>
      <p className="mt-3 text-gray-600">Não foi possível carregar esta página. Tente novamente em instantes.</p>
      <Button className="mt-6" onClick={reset}>
        Tentar novamente
      </Button>
    </main>
  );
}
