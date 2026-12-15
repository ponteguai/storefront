"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleAlert, PackageOpen } from "lucide-react";
import { ReviewForm } from "./review-form";
import { Button, buttonClass } from "@/components/ui/button";
import { getBrowserApi, useStore } from "@/components/store/store-provider";
import { isApiError } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/messages";
import type { ReviewFormData } from "@/lib/api/schemas";

type State = { status: "loading" } | { status: "ready"; form: ReviewFormData } | { status: "not_found" } | { status: "error"; message: string };

/** The page behind the review link a store sends after delivery (`<store>/avaliar/<code>`). Private: loaded in the browser, never cached. */
export function ReviewPage({ code }: { code: string }) {
  const { href, name } = useStore();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getBrowserApi()
      .getReviewByCode(code, { signal: controller.signal })
      .then((form) => setState({ status: "ready", form }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(isApiError(error) && error.status === 404 ? { status: "not_found" } : { status: "error", message: describeApiError(error, "review") });
      });
    return () => controller.abort();
  }, [code, attempt]);

  if (state.status === "loading") {
    return (
      <div aria-busy="true" role="status" className="space-y-3">
        <span className="sr-only">Carregando…</span>
        <div className="h-24 animate-pulse rounded-xl bg-gray-200" />
      </div>
    );
  }
  if (state.status === "not_found") {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <PackageOpen aria-hidden className="mx-auto size-12 text-gray-400" />
        <h1 className="mt-4 text-xl font-semibold text-gray-950">Link de avaliação não encontrado</h1>
        <p className="mt-2 text-gray-600">O link pode estar incompleto ou incorreto. Use o endereço exato que você recebeu da loja.</p>
        <Link href={href("/")} className={buttonClass({ className: "mt-6" })}>
          Ir para a loja
        </Link>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="mx-auto max-w-md py-12 text-center">
        <CircleAlert aria-hidden className="mx-auto size-10 text-red-700" />
        <p className="mt-3 text-gray-800">{state.message}</p>
        <Button className="mt-4" variant="secondary" onClick={() => (setState({ status: "loading" }), setAttempt((value) => value + 1))}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const { form } = state;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-950">Avaliar o pedido #{form.reference}</h1>
        <p className="text-sm text-gray-600">{form.store.name || name}</p>
      </div>
      <section aria-label="Sua avaliação" className="rounded-xl border border-gray-200 bg-white p-4">
        <ReviewForm form={form} save={(input) => getBrowserApi().rateByCode(code, input)} />
      </section>
      <Link href={href("/")} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline">
        Voltar para a loja
      </Link>
    </div>
  );
}
