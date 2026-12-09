import { ExternalLink, Truck } from "lucide-react";
import type { PublicOrder } from "@/lib/api/schemas";
import { formatDateOnly } from "@/lib/format/money";
import { EVENTS_VISIBLE, shipmentEventViews, type ShipmentEventView } from "@/lib/order-tracking";
import { shipmentStatusLabel } from "@/lib/order-status";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CopyButton } from "./copy-button";

type Shipment = PublicOrder["shipments"][number];

function EventItem({ view, latest }: { view: ShipmentEventView; latest: boolean }) {
  return (
    <li className="relative pb-4 last:pb-0">
      {/* The marker is decoration: the status is always spelled out in text, and the newest event says so */}
      <span
        aria-hidden
        className={cn("absolute -left-[1.4rem] top-1.5 size-2.5 rounded-full border-2 bg-white", latest ? "border-brand bg-brand" : "border-gray-400")}
      />
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-gray-700">
        {view.whenLabel && view.iso ? <time dateTime={view.iso}>{view.whenLabel}</time> : <span>Data não informada</span>}
        {latest ? <span className="rounded bg-gray-100 px-1.5 py-0.5 font-semibold text-gray-900">Mais recente</span> : null}
      </p>
      <p className="mt-0.5 break-words text-sm text-gray-900">
        {view.statusLabel ? <strong className="font-semibold">{view.statusLabel}</strong> : null}
        {view.statusLabel && view.description ? " — " : null}
        {view.description}
      </p>
      {view.location ? <p className="break-words text-xs text-gray-700">Local: {view.location}</p> : null}
    </li>
  );
}

/** The shipment's public timeline: a semantic ordered list (newest first); long ones fold into a native <details>. */
export function ShipmentTimeline({ shipmentIndex, events }: { shipmentIndex: number; events: Shipment["events"] }) {
  const views = shipmentEventViews(events);
  if (views.length === 0) return null;
  const visible = views.slice(0, EVENTS_VISIBLE);
  const rest = views.slice(EVENTS_VISIBLE);
  const headingId = `historico-envio-${shipmentIndex}`;

  return (
    <div className="mt-3 border-t border-gray-100 pt-3" data-shipment-timeline>
      <h4 id={headingId} className="text-sm font-semibold text-gray-950">
        Histórico do envio
      </h4>
      <ol aria-labelledby={headingId} className="ml-1.5 mt-3 border-l-2 border-gray-200 pl-5">
        {visible.map((view, index) => (
          <EventItem key={index} view={view} latest={index === 0} />
        ))}
      </ol>
      {rest.length > 0 ? (
        <details className="mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-text underline">
            Ver histórico completo ({views.length} eventos)
          </summary>
          <ol start={EVENTS_VISIBLE + 1} aria-label="Eventos anteriores do envio" className="ml-1.5 mt-2 border-l-2 border-gray-200 pl-5">
            {rest.map((view, index) => (
              <EventItem key={index} view={view} latest={false} />
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}

function ShipmentCard({ shipment, index, count }: { shipment: Shipment; index: number; count: number }) {
  const estimate = formatDateOnly(shipment.estimatedDeliveryDate);
  return (
    <li className="rounded-xl border border-gray-200 bg-white p-4" data-shipment>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-gray-950">
          <Truck aria-hidden className="size-5" />
          {count > 1 ? `Envio ${index + 1} de ${count}` : "Envio"}
        </p>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-800">{shipmentStatusLabel(shipment.status)}</span>
      </div>

      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-gray-600">Transportadora</dt>
          <dd className="break-words font-medium text-gray-950">{shipment.carrier ?? "A definir"}</dd>
        </div>
        <div>
          <dt className="text-gray-600">Código de rastreio</dt>
          <dd className="font-medium text-gray-950">
            {shipment.trackingCode ? (
              <span className="flex flex-wrap items-center gap-2">
                <code className="select-all break-all rounded bg-gray-100 px-1.5 py-0.5">{shipment.trackingCode}</code>
                <CopyButton text={shipment.trackingCode} />
              </span>
            ) : (
              "Ainda não informado"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-gray-600">Previsão de entrega</dt>
          <dd className="font-medium text-gray-950">{estimate ?? "A definir"}</dd>
        </div>
      </dl>

      {shipment.trackingUrl ? (
        <p className="mt-3">
          {/* Third-party page: new tab, and no access to this page nor to its referrer (the URL carries the order token) */}
          <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "md" })}>
            Rastrear na transportadora
            <ExternalLink aria-hidden className="size-4" />
            <span className="sr-only"> (abre em uma nova aba)</span>
          </a>
        </p>
      ) : null}

      <ShipmentTimeline shipmentIndex={index} events={shipment.events} />

      {shipment.items.length > 0 ? (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <p className="text-sm text-gray-600">Itens neste envio</p>
          <ul className="mt-1 list-inside list-disc text-sm text-gray-900">
            {shipment.items.map((item, itemIndex) => (
              <li key={itemIndex} className="break-words">
                {item.quantity} × {item.description}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

export function Shipments({ shipments }: { shipments: PublicOrder["shipments"] }) {
  return (
    <section aria-labelledby="envios">
      <h2 id="envios" className="text-lg font-semibold text-gray-950">
        Envios
      </h2>
      {shipments.length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-gray-300 bg-white p-4 text-sm text-gray-700">
          Ainda não há envios. Quando o pedido for despachado, a transportadora e o código de rastreio aparecem aqui.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {shipments.map((shipment, index) => (
            <ShipmentCard key={index} shipment={shipment} index={index} count={shipments.length} />
          ))}
        </ul>
      )}
    </section>
  );
}
