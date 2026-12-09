"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { PREVIEW_EXPIRED_TEXT } from "@/lib/theme/preview";

/** Shown when `?preview=` could not be used: the normal store is rendered, and this explains why. Dismissible. */
export function PreviewNotice({ kind }: { kind: "expired" | "unavailable" }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div role="status" className="border-b border-amber-300 bg-amber-50 text-amber-950">
      <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-2 text-sm">
        <p>
          <span className="font-semibold">{kind === "expired" ? PREVIEW_EXPIRED_TEXT : "Não foi possível carregar a pré-visualização"}.</span>{" "}
          {kind === "expired" ? "Gere um novo link no painel. Esta é a loja publicada." : "Atualize a página para tentar de novo. Esta é a loja publicada."}
        </p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Fechar aviso" className="grid size-8 shrink-0 place-items-center rounded hover:bg-amber-100">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
