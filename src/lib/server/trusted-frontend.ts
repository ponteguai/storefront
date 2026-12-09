import { headers } from "next/headers";
import { buildTrustedFrontendHeaders } from "@/lib/api/trusted-headers";

/**
 * `X-Frontend-Token` + `X-Client-Ip` for the current request, for server-side API calls that are not shared through
 * the data cache (search, previews). Server only: the token is never part of the client bundle.
 */
export async function trustedFrontendHeaders(): Promise<Record<string, string>> {
  try {
    const list = await headers();
    return buildTrustedFrontendHeaders((name) => list.get(name), process.env);
  } catch {
    // Outside a request (build time): there is no buyer
    return {};
  }
}
