"use client";

import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describeApiError } from "@/lib/api/messages";
import type { ReviewFormData } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";

const MAX_COMMENT = 1000;
const LABELS = ["Ruim", "Fraco", "Bom", "Muito bom", "Excelente"] as const;

export interface ReviewFormProps {
  form: ReviewFormData;
  /** Saves the review and returns the updated form (the page decides which endpoint: token or code). */
  save: (input: { rating: number; comment: string | null }) => Promise<ReviewFormData>;
}

/** The buyer rates the order: 1 to 5 stars and an optional comment. Rating again replaces the earlier review. */
export function ReviewForm({ form, save }: ReviewFormProps) {
  const [current, setCurrent] = useState(form);
  const [rating, setRating] = useState(form.review?.rating ?? 0);
  const [comment, setComment] = useState(form.review?.comment ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!current.canReview) {
    return (
      <p className="text-sm text-gray-700">
        Você poderá avaliar o pedido <strong>#{current.reference}</strong> depois que ele for entregue.
      </p>
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating < 1) {
      setError("Escolha de 1 a 5 estrelas.");
      return;
    }
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const next = await save({ rating, comment: comment.trim() === "" ? null : comment });
      setCurrent(next);
      setSaved(true);
    } catch (failure) {
      setError(describeApiError(failure, "review"));
    }
    setPending(false);
  }

  const reviewed = current.review !== null;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-950">Como foi o seu pedido?</legend>
        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Sua nota, de 1 a 5 estrelas">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="relative cursor-pointer rounded-md p-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} className="peer sr-only" aria-label={`${value} ${value === 1 ? "estrela" : "estrelas"}: ${LABELS[value - 1]}`} />
              <Star aria-hidden className={cn("size-9 transition", value <= rating ? "fill-amber-400 text-amber-500" : "text-gray-300 hover:text-amber-400")} />
            </label>
          ))}
          {rating > 0 ? <span className="ml-2 text-sm font-medium text-gray-800">{LABELS[rating - 1]}</span> : null}
        </div>
      </fieldset>

      <div className="space-y-1">
        <label htmlFor="review-comment" className="text-sm font-medium text-gray-950">
          Comentário <span className="font-normal text-gray-600">(opcional)</span>
        </label>
        <textarea
          id="review-comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={MAX_COMMENT}
          rows={4}
          className="block w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          placeholder="Conte o que você achou dos produtos e da entrega."
        />
        <p className="text-xs text-gray-600">{comment.length}/{MAX_COMMENT}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}
          {reviewed ? "Atualizar avaliação" : "Enviar avaliação"}
        </Button>
        <p role="status" aria-live="polite" className={saved ? "text-sm font-medium text-green-800" : "sr-only"}>
          {saved ? "Obrigado pela sua avaliação!" : ""}
        </p>
      </div>

      <div role="alert" aria-live="assertive" className={error ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" : "sr-only"}>
        {error}
      </div>
    </form>
  );
}
