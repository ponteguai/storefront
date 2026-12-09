import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { publicOrderSchema } from "@/lib/api/schemas";
import { RefundBanner } from "./refund-banner";
import { Shipments } from "./shipments";

const HOSTILE = '<img src=x onerror="alert(1)">';

function shipments(overrides: Record<string, unknown>[] = [{}]) {
  return publicOrderSchema.parse({
    reference: "AB12CD34",
    status: "in_fulfillment",
    totalCents: 1000,
    createdAt: "2026-12-01T12:00:00.000Z",
    store: { name: "Acme", slug: "acme" },
    items: [],
    payment: null,
    shipments: overrides.map((override) => ({ status: "in_transit", carrier: "Correios", trackingCode: "AA123BR", estimatedDeliveryDate: "2026-12-24", items: [{ description: "Tênis", quantity: 1 }], ...override })),
  }).shipments;
}

const events = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    occurredAt: new Date(Date.UTC(2026, 11, 1 + index, 12)).toISOString(),
    status: index === 0 ? "posted" : "in_transit",
    description: `Evento ${index + 1}`,
    location: index % 2 ? "Curitiba/PR" : null,
  }));

describe("Shipments", () => {
  it("renders the tracking link as a safe external link with an sr-only hint", () => {
    const html = renderToStaticMarkup(<Shipments shipments={shipments([{ trackingUrl: "https://rastreio.example.com/?c=AA123BR&x=1" }])} />);
    expect(html).toContain('href="https://rastreio.example.com/?c=AA123BR&amp;x=1"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Rastrear na transportadora");
    expect(html).toContain("(abre em uma nova aba)");
    expect(html).toContain("AA123BR");
  });

  it("has no tracking link without trackingUrl, nor a timeline without events (older API)", () => {
    const html = renderToStaticMarkup(<Shipments shipments={shipments([{}])} />);
    expect(html).not.toContain("Rastrear na transportadora");
    expect(html).not.toContain("Histórico do envio");
    expect(html).toContain("Previsão de entrega");
  });

  it("renders the timeline as an ordered list of <time> elements, newest first, with status as text", () => {
    const html = renderToStaticMarkup(<Shipments shipments={shipments([{ events: events(3) }])} />);
    expect(html).toContain('<ol aria-labelledby="historico-envio-0"');
    expect(html).toContain('id="historico-envio-0"');
    expect(html.match(/<time dateTime="/g)).toHaveLength(3);
    expect(html.indexOf("Evento 3")).toBeLessThan(html.indexOf("Evento 1"));
    expect(html.match(/Mais recente/g)).toHaveLength(1);
    expect(html).toContain("<strong");
    expect(html).toContain("Postado");
    expect(html).toContain("Local: Curitiba/PR");
    expect(html).not.toContain("<details");
  });

  it("folds long timelines into a native <details> without losing events", () => {
    const html = renderToStaticMarkup(<Shipments shipments={shipments([{ events: events(8) }])} />);
    expect(html).toContain("<details");
    expect(html).toContain("Ver histórico completo (8 eventos)");
    expect(html.match(/<time /g)).toHaveLength(8);
    expect(html).toContain('<ol start="6"');
  });

  it("numbers several shipments and keeps their timelines apart", () => {
    const html = renderToStaticMarkup(<Shipments shipments={shipments([{ events: events(1) }, { events: events(1), carrier: null, trackingCode: null }])} />);
    expect(html).toContain("Envio 1 de 2");
    expect(html).toContain("Envio 2 de 2");
    expect(html).toContain('id="historico-envio-1"');
    expect(html).toContain("Ainda não informado");
  });

  it("escapes hostile text from the carrier and the events", () => {
    const html = renderToStaticMarkup(
      <Shipments shipments={shipments([{ carrier: HOSTILE, trackingCode: HOSTILE, events: [{ occurredAt: "2026-12-01T12:00:00.000Z", status: null, description: HOSTILE, location: HOSTILE }] }])} />,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("shows an empty state without shipments", () => {
    expect(renderToStaticMarkup(<Shipments shipments={[]} />)).toContain("Ainda não há envios");
  });
});

describe("RefundBanner", () => {
  it("renders nothing without a refund", () => {
    expect(renderToStaticMarkup(<RefundBanner refund={null} totalCents={1000} />)).toBe("");
  });

  it("is a polite live region with an icon, a text title and the amounts", () => {
    const html = renderToStaticMarkup(<RefundBanner refund={{ status: "partial", refundedCents: 300, pendingCents: 100 }} totalCents={1000} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('data-refund="partial"');
    expect(html).toContain("Reembolso parcial");
    expect(html).toContain("<svg");
    expect(html).toContain("aria-hidden");
    expect(html).toMatch(/R\$\s10,00/);
    expect(html).toMatch(/R\$\s7,00/);
  });

  it("distinguishes pending and full", () => {
    expect(renderToStaticMarkup(<RefundBanner refund={{ status: "pending", refundedCents: 0, pendingCents: 500 }} totalCents={1000} />)).toContain("Reembolso em andamento");
    expect(renderToStaticMarkup(<RefundBanner refund={{ status: "full", refundedCents: 1000, pendingCents: 0 }} totalCents={1000} />)).toContain("Reembolso concluído");
  });
});
