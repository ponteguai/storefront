import { isApiError } from "@/lib/api/client";
import type { PostalCodeAddress } from "@/lib/api/schemas";

export type CepLookupStatus = "idle" | "loading" | "found" | "not_found";

/** pt-BR text of the CEP status line. Unavailable lookups (503, 429, offline) say nothing: the form simply stays manual. */
export const CEP_STATUS_MESSAGES: Record<CepLookupStatus, string> = {
  idle: "",
  loading: "Buscando CEP…",
  found: "CEP encontrado: confira o endereço.",
  not_found: "CEP não encontrado: preencha o endereço.",
};

export const CEP_LOOKUP_DEBOUNCE_MS = 350;

export interface CepLookupOptions {
  lookup: (digits: string, signal: AbortSignal) => Promise<PostalCodeAddress>;
  onStatus: (status: CepLookupStatus) => void;
  /** Only called for the CEP currently in the field. */
  onFound: (address: PostalCodeAddress) => void;
  delayMs?: number;
}

/**
 * Looks up the CEP once the field holds 8 digits: debounced, the previous request is aborted and any answer for a CEP
 * that is no longer in the field is ignored. Failures never block the form.
 */
export function createCepLookup({ lookup, onStatus, onFound, delayMs = CEP_LOOKUP_DEBOUNCE_MS }: CepLookupOptions) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  let current = "";

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    controller?.abort();
    controller = null;
  };

  return {
    /** Call with every new value of the CEP field. */
    input(value: string): void {
      const digits = value.replace(/\D/g, "");
      if (digits === current) return;
      current = digits;
      cancel();
      if (digits.length !== 8) {
        onStatus("idle");
        return;
      }
      const request = new AbortController();
      controller = request;
      onStatus("loading");
      timer = setTimeout(async () => {
        timer = null;
        try {
          const address = await lookup(digits, request.signal);
          if (request.signal.aborted || digits !== current) return;
          onStatus("found");
          onFound(address);
        } catch (error) {
          if (request.signal.aborted || digits !== current) return;
          const unknown = isApiError(error) && (error.status === 404 || error.status === 400);
          onStatus(unknown ? "not_found" : "idle");
        }
      }, delayMs);
    },
    dispose(): void {
      current = "";
      cancel();
    },
  };
}
