import { createApiClient } from "./client";
import { frontendTokenHeaders } from "./trusted-headers";

/** Server-side API URL (SSR and proxy). May be an internal address; browsers use NEXT_PUBLIC_API_URL instead. */
export const serverApiUrl = (): string => (process.env.API_URL || "http://localhost:3001").replace(/\/+$/, "");

/** `X-Frontend-Token` for every server-side call (never imported by client code; empty when the token is unset). */
export const serverApiHeaders = (): Record<string, string> => frontendTokenHeaders(process.env);

export const serverApi = createApiClient({ baseUrl: serverApiUrl(), timeoutMs: 8_000, headers: serverApiHeaders() });
