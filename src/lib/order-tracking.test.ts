import { describe, expect, it } from "vitest";
import { parseRefund, publicOrderSchema, type ShipmentEvent } from "@/lib/api/schemas";
import { paymentStatusLabel, shipmentStatusLabel } from "./order-status";
import { refundBanner, shipmentEventViews } from "./order-tracking";

const event = (overrides: Partial<ShipmentEvent> = {}): ShipmentEvent => ({
  occurredAt: "2026-12-20T14:05:00.000Z",
  status: "in_transit",
  description: "Objeto em trânsito",
  location: "Curitiba/PR",
  ...overrides,
});

describe("shipmentEventViews", () => {
  it("formats in pt-BR (America/Sao_Paulo), keeps the ISO for <time> and spells the status out", () => {
    const [view] = shipmentEventViews([event()]);
    expect(view).toEqual({
      iso: "2026-12-20T14:05:00.000Z",
      whenLabel: expect.stringMatching(/20\/12\/2026.*11:05/),
      statusLabel: "Em trânsito",
      description: "Objeto em trânsito",
      location: "Curitiba/PR",
    });
  });

  it("orders newest first even when the API sends them otherwise, stably", () => {
    const views = shipmentEventViews([
      event({ occurredAt: "2026-12-18T10:00:00.000Z", description: "a" }),
      event({ occurredAt: "2026-12-20T10:00:00.000Z", description: "b" }),
      event({ occurredAt: "2026-12-20T10:00:00.000Z", description: "c" }),
      event({ occurredAt: "não é data", description: "d" }),
    ]);
    expect(views.map((view) => view.description)).toEqual(["b", "c", "a", "d"]);
    expect(views[3]).toMatchObject({ iso: null, whenLabel: null });
  });

  it("handles null status/location, blank descriptions and unknown statuses", () => {
    const views = shipmentEventViews([
      event({ status: null, location: null, description: "  Nota da transportadora  " }),
      event({ status: "mystery", description: "" }),
      event({ status: null, description: "   " }),
    ]);
    expect(views).toHaveLength(2); // the one with neither status nor text is useless
    expect(views[0]).toMatchObject({ statusLabel: null, description: "Nota da transportadora", location: null });
    expect(views[1]).toMatchObject({ statusLabel: "Em andamento", description: "" });
  });

  it("returns an empty list for no events", () => {
    expect(shipmentEventViews([])).toEqual([]);
  });
});

describe("refundBanner", () => {
  it("is null without a refund", () => {
    expect(refundBanner(null, 10_000)).toBeNull();
  });

  it("full: polite copy and net paid of zero", () => {
    const model = refundBanner({ status: "full", refundedCents: 10_000, pendingCents: 0 }, 10_000);
    expect(model).toMatchObject({ kind: "full", title: "Reembolso concluído", netPaidCents: 0 });
    expect(model?.text).toContain("R$");
    expect(model?.lines.map((line) => line.label)).toEqual(["Total do pedido", "Já devolvido", "Valor pago, descontado o reembolso"]);
  });

  it("full without amounts still reads well", () => {
    const model = refundBanner({ status: "full", refundedCents: 0, pendingCents: 0 }, 5_000);
    expect(model?.text).toContain("devolvido a você");
    expect(model?.netPaidCents).toBeNull();
  });

  it("partial: shows refunded, what is still pending and the net paid", () => {
    const model = refundBanner({ status: "partial", refundedCents: 3_000, pendingCents: 1_000 }, 10_000);
    expect(model?.kind).toBe("partial");
    expect(model?.netPaidCents).toBe(7_000);
    expect(model?.lines).toEqual([
      { label: "Total do pedido", cents: 10_000 },
      { label: "Já devolvido", cents: 3_000 },
      { label: "Devolução em andamento", cents: 1_000 },
      { label: "Valor pago, descontado o reembolso", cents: 7_000, emphasis: true },
    ]);
    expect(model?.text).toContain("aguardam confirmação");
  });

  it("pending: nothing returned yet, so no net paid line", () => {
    const model = refundBanner({ status: "pending", refundedCents: 0, pendingCents: 4_000 }, 10_000);
    expect(model).toMatchObject({ kind: "pending", title: "Reembolso em andamento", netPaidCents: null });
    expect(model?.lines.map((line) => line.label)).toEqual(["Total do pedido", "Devolução em andamento"]);
  });

  it("never shows a negative net paid when refunded exceeds the total", () => {
    expect(refundBanner({ status: "full", refundedCents: 12_000, pendingCents: 0 }, 10_000)?.netPaidCents).toBe(0);
  });
});

describe("labels", () => {
  it("covers the new payment statuses and the cancelled shipment", () => {
    expect(paymentStatusLabel("partially_refunded")).toBe("Pagamento parcialmente reembolsado");
    expect(paymentStatusLabel("refunded")).toBe("Pagamento reembolsado");
    expect(shipmentStatusLabel("cancelled")).toBe("Envio cancelado");
    expect(paymentStatusLabel("something_new")).toBeTruthy();
  });
});

describe("parseRefund", () => {
  it("accepts the contract shape", () => {
    expect(parseRefund({ status: "partial", refundedCents: 100, pendingCents: 50 })).toEqual({ status: "partial", refundedCents: 100, pendingCents: 50 });
  });

  it("is null for missing, null, non-objects and empty refunds", () => {
    for (const value of [undefined, null, "full", 3, [], { status: "pending", refundedCents: 0, pendingCents: 0 }]) expect(parseRefund(value), String(value)).toBeNull();
  });

  it("clamps junk amounts and derives an unknown status from them", () => {
    expect(parseRefund({ status: "weird", refundedCents: -5, pendingCents: 20 })).toEqual({ status: "pending", refundedCents: 0, pendingCents: 20 });
    expect(parseRefund({ status: "weird", refundedCents: 20.5, pendingCents: "7" })).toBeNull();
    expect(parseRefund({ status: "weird", refundedCents: 20, pendingCents: 7 })).toEqual({ status: "partial", refundedCents: 20, pendingCents: 7 });
    expect(parseRefund({ status: "full" })).toEqual({ status: "full", refundedCents: 0, pendingCents: 0 });
  });
});

describe("publicOrderSchema: tracking fields and older API versions", () => {
  const base = {
    reference: "AB12CD34",
    status: "in_fulfillment",
    totalCents: 3000,
    createdAt: "2026-12-01T12:00:00.000Z",
    store: { name: "Acme", slug: "acme" },
    items: [],
    payment: { status: "paid", checkoutUrl: null },
  };
  const shipment = { status: "posted", carrier: "Correios", trackingCode: "AA1", estimatedDeliveryDate: null, items: [] };

  it("reads trackingUrl, events and refund of the current API", () => {
    const order = publicOrderSchema.parse({
      ...base,
      shipments: [{ ...shipment, trackingUrl: "https://rastreio.example.com/?c=AA1", events: [event()], futureField: { x: 1 } }],
      refund: { status: "pending", refundedCents: 0, pendingCents: 500 },
      anotherFutureField: true,
    });
    expect(order.shipments[0]?.trackingUrl).toBe("https://rastreio.example.com/?c=AA1");
    expect(order.shipments[0]?.events).toEqual([event()]);
    expect(order.refund).toEqual({ status: "pending", refundedCents: 0, pendingCents: 500 });
  });

  it("an older API (no trackingUrl/events/refund) still parses, with safe defaults", () => {
    const order = publicOrderSchema.parse({ ...base, shipments: [shipment] });
    expect(order.shipments[0]).toMatchObject({ trackingUrl: null, events: [] });
    expect(order.refund).toBeNull();
  });

  it("drops unsafe tracking links instead of rendering them", () => {
    for (const trackingUrl of ["javascript:alert(1)", "data:text/html,x", "http://rastreio.example.com", "https://user:pass@x.example.com", "not a url", ""]) {
      const order = publicOrderSchema.parse({ ...base, shipments: [{ ...shipment, trackingUrl }] });
      expect(order.shipments[0]?.trackingUrl, trackingUrl).toBeNull();
    }
  });

  it("drops malformed events but keeps the order and the good events", () => {
    const order = publicOrderSchema.parse({
      ...base,
      shipments: [{ ...shipment, events: [event(), null, "x", { description: 1 }, { occurredAt: "2026-12-01T00:00:00Z" }, event({ status: null, location: null })] }],
    });
    expect(order.shipments[0]?.events).toHaveLength(2);
  });

  it("tolerates null events and a garbage refund", () => {
    const order = publicOrderSchema.parse({ ...base, shipments: [{ ...shipment, events: null, trackingUrl: null }], refund: "yes" });
    expect(order.shipments[0]?.events).toEqual([]);
    expect(order.refund).toBeNull();
  });
});
