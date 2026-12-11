"use client";

import { createContext, useContext, useMemo } from "react";
import { createApiClient, type ApiClient } from "@/lib/api/client";
import { PUBLIC_API_URL } from "@/lib/api/public-url";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";

interface StoreClientContext extends StoreContext {
  name: string;
  contactPhone: string | null;
  contactEmail: string | null;
  testMode: boolean;
  /** False when the store has no payment gateway (an older API omits the field: true). */
  onlinePayments: boolean;
}

const Ctx = createContext<StoreClientContext | null>(null);

export function StoreProvider({ value, children }: { value: StoreClientContext; children: React.ReactNode }) {
  const { slug, mode, preview, name, contactPhone, contactEmail, testMode, onlinePayments } = value;
  const memo = useMemo(
    () => ({ slug, mode, preview, name, contactPhone, contactEmail, testMode, onlinePayments }),
    [slug, mode, preview, name, contactPhone, contactEmail, testMode, onlinePayments],
  );
  return <Ctx.Provider value={memo}>{children}</Ctx.Provider>;
}

export function useStore() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useStore must be used inside <StoreProvider>");
  const { slug, mode, preview } = value;
  return useMemo(() => ({ ...value, href: (path?: string) => storeHref({ slug, mode, preview }, path) }), [value, slug, mode, preview]);
}

let browserApi: ApiClient | null = null;

/** The API client buyers' browsers use: straight to NEXT_PUBLIC_API_URL, so rate limits count per buyer IP. */
export function getBrowserApi(): ApiClient {
  browserApi ??= createApiClient({
    baseUrl: PUBLIC_API_URL,
    defaults: { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", mode: "cors" },
  });
  return browserApi;
}
