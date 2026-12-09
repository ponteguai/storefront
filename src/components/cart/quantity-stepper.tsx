"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { MAX_QUANTITY, clampQuantity } from "@/lib/cart/model";

export function QuantityStepper({ value, onChange, label }: { value: number; onChange: (next: number) => void; label: string }) {
  // While typing, the field may be empty or partial; the cart only changes when the value is committed
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (text: string) => {
    setDraft(null);
    const parsed = Number.parseInt(text, 10);
    if (Number.isFinite(parsed)) onChange(clampQuantity(parsed));
  };

  return (
    <div className="inline-flex items-center rounded-lg border border-gray-300 bg-white" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`Diminuir quantidade de ${label}`}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className="grid size-11 place-items-center rounded-l-lg hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={`Quantidade de ${label}`}
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 4))}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(event.currentTarget.value);
        }}
        className="h-11 w-14 border-x border-gray-300 text-center text-base outline-offset-0"
      />
      <button
        type="button"
        aria-label={`Aumentar quantidade de ${label}`}
        disabled={value >= MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
        className="grid size-11 place-items-center rounded-r-lg hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}
