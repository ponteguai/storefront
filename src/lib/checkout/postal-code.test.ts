import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import type { PostalCodeAddress } from "@/lib/api/schemas";
import { CEP_LOOKUP_DEBOUNCE_MS, CEP_STATUS_MESSAGES, createCepLookup, type CepLookupStatus } from "./postal-code";

const answer = (postalCode: string): PostalCodeAddress => ({ postalCode, street: "Avenida Brasil", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" });

function setup(lookup: (digits: string, signal: AbortSignal) => Promise<PostalCodeAddress>) {
  const statuses: CepLookupStatus[] = [];
  const found: PostalCodeAddress[] = [];
  const spy = vi.fn(lookup);
  const cep = createCepLookup({ lookup: spy, onStatus: (status) => statuses.push(status), onFound: (address) => found.push(address) });
  return { cep, spy, statuses, found };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createCepLookup", () => {
  it("looks up only once the field has 8 digits, after the debounce, and reports the answer", async () => {
    const { cep, spy, statuses, found } = setup(async (digits) => answer(digits));
    cep.input("8585");
    cep.input("85851-00");
    expect(spy).not.toHaveBeenCalled();
    cep.input("85851-000");
    expect(statuses.at(-1)).toBe("loading");
    await vi.advanceTimersByTimeAsync(CEP_LOOKUP_DEBOUNCE_MS - 1);
    expect(spy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(spy).toHaveBeenCalledWith("85851000", expect.any(AbortSignal));
    expect(found).toEqual([answer("85851000")]);
    expect(statuses.at(-1)).toBe("found");
  });

  it("does not look up the same CEP twice in a row, but does after it was edited", async () => {
    const { cep, spy } = setup(async (digits) => answer(digits));
    cep.input("85851-000");
    await vi.runAllTimersAsync();
    cep.input("85851000");
    await vi.runAllTimersAsync();
    expect(spy).toHaveBeenCalledTimes(1);
    cep.input("85851-00");
    cep.input("85851-000");
    await vi.runAllTimersAsync();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("aborts the previous request and ignores its late answer", async () => {
    const pending: { digits: string; signal: AbortSignal; resolve: (value: PostalCodeAddress) => void }[] = [];
    const { cep, found, statuses } = setup((digits, signal) => new Promise((resolve) => pending.push({ digits, signal, resolve })));
    cep.input("01310-100");
    await vi.runAllTimersAsync();
    cep.input("85851-000");
    expect(pending[0]!.signal.aborted).toBe(true);
    await vi.runAllTimersAsync();
    pending[1]!.resolve(answer("85851000"));
    pending[0]!.resolve(answer("01310100"));
    await vi.runAllTimersAsync();
    expect(found).toEqual([answer("85851000")]);
    expect(statuses.filter((status) => status === "found")).toHaveLength(1);
  });

  it("drops the answer when the CEP was shortened meanwhile, and goes back to idle", async () => {
    let resolve: (value: PostalCodeAddress) => void = () => undefined;
    const { cep, found, statuses } = setup(() => new Promise((done) => (resolve = done)));
    cep.input("85851-000");
    await vi.runAllTimersAsync();
    cep.input("85851-00");
    resolve(answer("85851000"));
    await vi.runAllTimersAsync();
    expect(found).toEqual([]);
    expect(statuses.at(-1)).toBe("idle");
  });

  it("says 'not found' for 404 and stays silent (manual form) for 503, 429 and network errors", async () => {
    for (const [error, expected] of [
      [new ApiError(404, "not_found", "x"), "not_found"],
      [new ApiError(400, "validation_error", "x"), "not_found"],
      [new ApiError(503, "unavailable", "x"), "idle"],
      [new ApiError(429, "http_error", "x", 30), "idle"],
      [new ApiError(0, "network", "x"), "idle"],
    ] as const) {
      const { cep, found, statuses } = setup(async () => {
        throw error;
      });
      cep.input("85851-000");
      await vi.runAllTimersAsync();
      expect(statuses.at(-1), String(error.status)).toBe(expected);
      expect(found).toEqual([]);
    }
    expect(CEP_STATUS_MESSAGES.not_found).toBe("CEP não encontrado: preencha o endereço.");
    expect(CEP_STATUS_MESSAGES.idle).toBe("");
  });

  it("dispose cancels a pending lookup", async () => {
    const { cep, spy } = setup(async (digits) => answer(digits));
    cep.input("85851-000");
    cep.dispose();
    await vi.runAllTimersAsync();
    expect(spy).not.toHaveBeenCalled();
  });
});
