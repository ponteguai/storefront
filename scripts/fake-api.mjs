// Minimal fake of the platform's public API, for working on the storefront without Postgres or the real API.
//   node scripts/fake-api.mjs            (port 3001, or FAKE_API_PORT)
// Stores: "demo" (30 products, brand color), "velho" (former slug of demo), "suspensa" (404). Host
// "minhaloja.example.org" resolves as a custom domain of "demo". Notes containing "sem-pagamento" or "erro-gateway"
// make checkout answer with a paymentIssue. shippingAddress is validated like the real API (400 naming the field).
// Test mode: FAKE_TEST_MODE=1 or POST /__testmode?on=1|0 (profile `testMode`, orders `isTest`); FAKE_OMIT_TEST_FIELDS=1 drops both
// (and `onlinePayments`, like an older API). FAKE_NO_GATEWAY=1: a store without a payment gateway (`onlinePayments: false`).
// Themes: see THEMES below (saved theme via FAKE_THEME, preview via ?preview=ok-night | ok-linen | ok-hostile).
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";

const PORT = Number(process.env.FAKE_API_PORT ?? 3001);
const DEMO = { slug: "demo", name: "Loja Demo", description: "Produtos do Paraguai com envio para todo o Brasil.\nCompras sob encomenda.", logoUrl: null, primaryColor: "#0f766e", contactEmail: "contato@demo.example.com", contactPhone: "+55 45 99999-0000", customDomain: null, redirectToSlug: null };

// Themes. FAKE_THEME=night|linen|none picks the SAVED theme of "demo" (default none: classic look).
// Preview tokens: "ok-night" and "ok-linen" return that theme; "ok-hostile" returns a theme full of markup in its
// texts; any other token answers 401 (expired).
const THEMES = {
  night: {
    version: 1,
    palette: { primary: "#f59e0b", accent: "#38bdf8", background: "#0f172a", surface: "#1e293b", text: "#f1f5f9", muted: "#94a3b8" },
    fontPair: "elegant",
    radius: "full",
    density: "spacious",
    layout: { header: "centered", hero: "banner", grid: "grid-3", card: "overlay", footer: "columns" },
    hero: { headline: "Importados do Paraguai, entregues no Brasil", subheadline: "Compre com segurança e acompanhe cada envio.", ctaLabel: "Ver produtos" },
    sections: ["featured", "benefits", "about", "contact"],
    about: "Somos uma loja de revenda com anos de experiência em compras no Paraguai.",
    benefits: [
      { title: "Envio para todo o Brasil", text: "Acompanhe pelo código de rastreio." },
      { title: "Preço justo", text: "Sem surpresas no fechamento." },
      { title: "Atendimento humano", text: "Fale com a gente pelo WhatsApp." },
    ],
  },
  linen: {
    version: 1,
    palette: { primary: "#9a3412", accent: null, background: "#faf5ef", surface: "#ffffff", text: "#292524", muted: null },
    fontPair: "classic-serif",
    radius: "sm",
    density: "compact",
    layout: { header: "minimal", hero: "split", grid: "list", card: "flat", footer: "simple" },
    hero: { headline: "Perfumes e eletrônicos", subheadline: null, ctaLabel: "Comprar agora" },
    sections: ["about", "featured"],
    about: null,
    benefits: [],
  },
};
THEMES.hostile = {
  ...THEMES.linen,
  layout: { ...THEMES.linen.layout, hero: "centered", grid: "grid-2", card: "shadow" },
  hero: { headline: "<img src=x onerror=alert(1)>Oferta", subheadline: "<script>alert(2)</script>", ctaLabel: "<b>Ver</b>" },
  about: "<img src=x onerror=alert(3)> sobre nós",
};
const savedTheme = THEMES[process.env.FAKE_THEME ?? ""] ?? null;
// Test mode: FAKE_TEST_MODE=1 at start, or POST /__testmode?on=1|0 while running (the storefront caches the profile up to 60 s).
// Orders keep the mode they were created in (`isTest`), like the real API.
let testMode = ["1", "true"].includes(process.env.FAKE_TEST_MODE ?? "");
// FAKE_OMIT_TEST_FIELDS=1 emulates an older API that has neither `testMode` nor `isTest`.
const omitTestFields = Boolean(process.env.FAKE_OMIT_TEST_FIELDS);
const onlinePayments = !["1", "true"].includes(process.env.FAKE_NO_GATEWAY ?? "");
const paymentFields = () => (omitTestFields ? {} : { onlinePayments });
const profile = () => ({ ...DEMO, theme: savedTheme, ...(omitTestFields ? {} : { testMode }), ...paymentFields() });

const products = Array.from({ length: 30 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  sku: `SKU-${i + 1}`,
  name: i === 0 ? "Perfume <b>Árabe</b> 100ml" : `Produto de teste ${i + 1}`,
  description: i === 0 ? "Linha 1\nLinha 2 <script>alert(1)</script>" : "Descrição do produto.",
  imageUrls: [],
  priceCents: 1990 + i * 500,
  currency: "BRL",
}));

const orders = new Map();
const checkouts = new Map();

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

// Mirrors the API's parseShippingAddress: returns { address } or { error } naming the field.
function parseAddress(value) {
  if (value === undefined || value === null) return { address: null };
  if (typeof value !== "object" || Array.isArray(value)) return { error: "shippingAddress must be an object" };
  const postalCode = typeof value.postalCode === "string" ? value.postalCode.replace(/\D/g, "") : "";
  if (postalCode.length !== 8) return { error: "shippingAddress.postalCode must have 8 digits (CEP)" };
  const state = typeof value.state === "string" ? value.state.trim().toUpperCase() : "";
  if (!UFS.includes(state)) return { error: "shippingAddress.state must be a Brazilian state code (UF)" };
  const text = (field, min, max, optional = false) => {
    const raw = value[field];
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (optional && (raw === undefined || raw === null || trimmed === "")) return { value: null };
    if (typeof raw !== "string") return { error: `shippingAddress.${field} must be a string` };
    if (trimmed.length < min || trimmed.length > max) return { error: `shippingAddress.${field} must have between ${min} and ${max} characters` };
    return { value: trimmed };
  };
  const fields = { recipientName: text("recipientName", 2, 120), street: text("street", 1, 160), number: text("number", 1, 20), complement: text("complement", 1, 80, true), neighborhood: text("neighborhood", 1, 80), city: text("city", 1, 80) };
  for (const result of Object.values(fields)) if (result.error) return { error: result.error };
  return { address: { recipientName: fields.recipientName.value, postalCode, street: fields.street.value, number: fields.number.value, complement: fields.complement.value, neighborhood: fields.neighborhood.value, city: fields.city.value, state } };
}

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
};
const err = (res, status, code, message, headers) => send(res, status, { error: { code, message } }, headers);

function quote(items) {
  if (!Array.isArray(items) || items.length === 0) return { error: "the cart is empty" };
  const lines = [];
  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product) return { error: `product ${item.productId} is not available in this store` };
    lines.push({ productId: product.id, name: product.name, quantity: item.quantity, unitPriceCents: product.priceCents, lineTotalCents: product.priceCents * item.quantity });
  }
  return { lines, totalCents: lines.reduce((sum, line) => sum + line.lineTotalCents, 0), currency: "BRL" };
}

const server = createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-expose-headers", "Retry-After, X-Total-Count");
    res.setHeader("vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "Content-Type, Idempotency-Key" });
    return res.end();
  }

  const url = new URL(req.url ?? "/", "http://x");
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body = {};
    try {
      body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    } catch {}
    const path = url.pathname;
    // The method and the path come from the request: strip line breaks so each request is exactly one log line
    const logMethod = req.method.replace(/\n|\r/g, "");
    const logUrl = req.url.replace(/\n|\r/g, "");
    console.log(logMethod, logUrl);

    if (path === "/v1/public/resolve") {
      const host = url.searchParams.get("host") ?? "";
      const slug = url.searchParams.get("slug") ?? "";
      if (host === "minhaloja.example.org") return send(res, 200, { slug: "demo", name: DEMO.name, mode: "custom_domain", customDomain: host, redirectToSlug: null });
      if (slug === "demo") return send(res, 200, { slug: "demo", name: DEMO.name, mode: "path", customDomain: null, redirectToSlug: null });
      if (slug === "velho") return send(res, 200, { slug: "demo", name: DEMO.name, mode: "path", customDomain: null, redirectToSlug: "demo" });
      return err(res, 404, "not_found", "Store not found");
    }

    const store = /^\/v1\/public\/stores\/([^/]+)(\/.*)?$/.exec(path);
    if (store) {
      const [, slug, rest = ""] = store;
      if (slug !== "demo" && slug !== "velho") return err(res, 404, "not_found", "Store not found");
      if (rest === "" && req.method === "GET") return send(res, 200, slug === "velho" ? { ...profile(), redirectToSlug: "demo" } : profile());
      if (rest === "/theme-preview" && req.method === "GET") {
        const token = url.searchParams.get("token") ?? "";
        const name = token.startsWith("ok-") ? token.slice(3) : null;
        return name && THEMES[name] ? send(res, 200, { theme: THEMES[name] }) : err(res, 401, "unauthenticated", "Invalid or expired preview token");
      }
      if (rest === "/products" && req.method === "GET") {
        const q = (url.searchParams.get("q") ?? "").toLowerCase();
        const limit = Math.min(Number(url.searchParams.get("limit") ?? 24), 100);
        const offset = Number(url.searchParams.get("offset") ?? 0);
        const matching = products.filter((p) => p.name.toLowerCase().includes(q));
        // Like the real API: the body is a plain array, the match count (ignoring paging) is in X-Total-Count.
        // FAKE_NO_TOTAL=1 omits the header to exercise the storefront's fallback.
        return send(res, 200, matching.slice(offset, offset + limit), process.env.FAKE_NO_TOTAL ? {} : { "x-total-count": String(matching.length) });
      }
      const one = /^\/products\/([^/]+)$/.exec(rest);
      if (one && req.method === "GET") {
        const product = products.find((p) => p.id === one[1]);
        return product ? send(res, 200, product) : err(res, 404, "not_found", "Product not found");
      }
      if (rest === "/quote" && req.method === "POST") {
        const result = quote(body.items);
        return result.error ? err(res, 400, "validation_error", result.error) : send(res, 200, result);
      }
      if (rest === "/checkout" && req.method === "POST") {
        const key = req.headers["idempotency-key"];
        if (key && checkouts.has(key)) return send(res, 201, checkouts.get(key));
        const priced = quote(body.items);
        if (priced.error) return err(res, 400, "validation_error", priced.error);
        if (!body.customer?.email && !body.customer?.phone) return err(res, 400, "validation_error", "provide a phone or an email");
        const parsedAddress = parseAddress(body.shippingAddress);
        if (parsedAddress.error) return err(res, 400, "validation_error", parsedAddress.error);
        const token = randomBytes(32).toString("base64url");
        const notes = String(body.notes ?? "");
        const paymentIssue = !onlinePayments || notes.includes("sem-pagamento") ? "not_available" : notes.includes("erro-gateway") ? "gateway_error" : null;
        const checkoutUrl = paymentIssue ? null : `https://pagamento.example.com/pay/${randomUUID()}`;
        const result = { reference: token.slice(0, 8).toUpperCase(), token, status: "pending_payment", ...(omitTestFields ? {} : { isTest: testMode }), totalCents: priced.totalCents, items: priced.lines.map((l) => ({ description: l.name, quantity: l.quantity, unitPriceCents: l.unitPriceCents })), checkoutUrl, paymentIssue, ...paymentFields() };
        orders.set(token, { ...result, createdAt: new Date().toISOString(), paid: false, shippingAddress: parsedAddress.address });
        if (key) checkouts.set(key, result);
        return send(res, 201, result);
      }
    }

    const cep = /^\/v1\/public\/postal-codes\/([^/]+)$/.exec(path);
    if (cep && req.method === "GET") {
      const digits = decodeURIComponent(cep[1]);
      if (!/^\d{5}-?\d{3}$/.test(digits)) return err(res, 400, "validation_error", "postalCode must have 8 digits (CEP)");
      const plain = digits.replace("-", "");
      // 85851000: full address; 85850000: city-wide CEP (no street/neighborhood); 99999999: providers down; anything else: 404
      if (plain === "85851000") return send(res, 200, { postalCode: "85851-000", street: "Avenida Brasil", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" });
      if (plain === "85850000") return send(res, 200, { postalCode: "85850-000", street: null, neighborhood: null, city: "Foz do Iguaçu", state: "PR" });
      if (plain === "99999999") return err(res, 503, "unavailable", "Postal code lookup unavailable");
      return err(res, 404, "not_found", "Postal code not found");
    }

    const order = /^\/v1\/public\/orders\/([^/]+)(\/payment-link)?$/.exec(path);
    if (order) {
      const found = orders.get(order[1]);
      if (!found) return err(res, 404, "not_found", "Order not found");
      if (order[2] && !onlinePayments) return err(res, 422, "payment_not_available", "The store does not take payments online");
      if (order[2]) return send(res, 200, { checkoutUrl: `https://pagamento.example.com/pay/${randomUUID()}` });
      return send(res, 200, {
        reference: found.reference,
        status: found.paid ? "in_fulfillment" : "pending_payment",
        ...(omitTestFields ? {} : { isTest: found.isTest === true }),
        ...paymentFields(),
        totalCents: found.totalCents,
        createdAt: found.createdAt,
        store: { name: DEMO.name, slug: "demo" },
        shippingAddress: found.shippingAddress,
        items: found.items,
        shipments: found.paid
          ? [
              {
                status: "in_transit",
                carrier: "Correios",
                trackingCode: "AA123456789BR",
                trackingUrl: "https://rastreamento.example.com/?codigo=AA123456789BR",
                estimatedDeliveryDate: "2026-12-24",
                items: found.items.slice(0, 1).map((i) => ({ description: i.description, quantity: i.quantity })),
                events: [
                  { occurredAt: "2026-12-20T14:05:00.000Z", status: "in_transit", description: "Objeto em transferência para a unidade de destino", location: "Curitiba/PR" },
                  { occurredAt: "2026-12-19T09:30:00.000Z", status: "in_transit", description: "Objeto em trânsito", location: "Foz do Iguaçu/PR" },
                  { occurredAt: "2026-12-18T16:10:00.000Z", status: "posted", description: "Objeto postado", location: "Ciudad del Este" },
                ],
              },
              { status: "pending", carrier: null, trackingCode: null, trackingUrl: null, estimatedDeliveryDate: null, events: [], items: found.items.slice(1).map((i) => ({ description: i.description, quantity: i.quantity })) },
            ]
          : [],
        payment: { status: found.refund ? (found.refund.status === "full" ? "refunded" : "partially_refunded") : found.paid ? "paid" : "pending", checkoutUrl: found.paid ? null : found.checkoutUrl },
        refund: found.refund ?? null,
      });
    }

    if (path === "/__pay" && req.method === "POST") {
      for (const o of orders.values()) o.paid = true;
      return send(res, 200, { ok: true });
    }
    // POST /__refund?mode=pending|partial|full|none marks every order as paid and refunded accordingly
    if (path === "/__refund" && req.method === "POST") {
      const mode = url.searchParams.get("mode") ?? "partial";
      for (const o of orders.values()) {
        o.paid = true;
        const total = o.totalCents;
        o.refund =
          mode === "none" ? null
          : mode === "full" ? { status: "full", refundedCents: total, pendingCents: 0 }
          : mode === "pending" ? { status: "pending", refundedCents: 0, pendingCents: Math.floor(total / 2) }
          : { status: "partial", refundedCents: Math.floor(total / 3), pendingCents: Math.floor(total / 6) };
      }
      return send(res, 200, { ok: true, mode });
    }
    // POST /__testmode?on=1|0 switches the store's test mode (existing orders keep theirs)
    if (path === "/__testmode" && req.method === "POST") {
      testMode = ["1", "true"].includes(url.searchParams.get("on") ?? "1");
      return send(res, 200, { ok: true, testMode });
    }
    return err(res, 404, "not_found", "Not found");
  });
});

server.listen(PORT, () => console.log(`fake platform API on http://localhost:${PORT} (POST /__pay marks every order as paid; POST /__refund?mode=pending|partial|full|none sets a refund; POST /__testmode?on=1|0 toggles test mode)`));
