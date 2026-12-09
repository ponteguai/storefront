import { Undo2 } from "lucide-react";
import type { Refund } from "@/lib/api/schemas";
import { formatBRL } from "@/lib/format/money";
import { refundBanner } from "@/lib/order-tracking";
import { cn } from "@/lib/utils";

/**
 * Refund notice of the order page. Polite and informative (never alarming): an icon and a text title carry the meaning,
 * color is only a hint. Renders nothing when there is no refund.
 */
export function RefundBanner({ refund, totalCents }: { refund: Refund | null; totalCents: number }) {
  const model = refundBanner(refund, totalCents);
  if (!model) return null;

  return (
    <section
      role="status"
      aria-labelledby="reembolso"
      data-refund={model.kind}
      className={cn("rounded-xl border p-4", model.kind === "pending" ? "border-blue-200 bg-blue-50 text-blue-950" : "border-green-200 bg-green-50 text-green-950")}
    >
      <h2 id="reembolso" className="flex items-center gap-2 text-lg font-semibold">
        <Undo2 aria-hidden className="size-5" />
        {model.title}
      </h2>
      <p className="mt-1 text-sm">{model.text}</p>
      <dl className="mt-3 space-y-1 text-sm">
        {model.lines.map((line) => (
          <div key={line.label} className={cn("flex justify-between gap-3", line.emphasis && "border-t border-current/20 pt-1 font-bold")}>
            <dt>{line.label}</dt>
            <dd>{formatBRL(line.cents)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
