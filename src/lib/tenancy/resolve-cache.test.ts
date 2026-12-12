import { describe, expect, it, vi } from "vitest";
import type { ResolveOutcome, StoreResolver } from "./api-resolver";
import { createCachedResolver } from "./resolve-cache";

const found: ResolveOutcome = { status: "found", store: { slug: "acme", name: "Acme", mode: "path", customDomain: null, redirectToSlug: null, externalFrontendUrl: null } };
const notFound: ResolveOutcome = { status: "not_found" };
const failed = (retryAfterSeconds: number | null = null): ResolveOutcome => ({ status: "error", retryAfterSeconds });

function setup(outcomes: ResolveOutcome[] | ((call: number) => ResolveOutcome), options: Parameters<typeof createCachedResolver>[1] = {}) {
  let now = 1_000_000;
  let calls = 0;
  const inner = vi.fn<StoreResolver>(async () => {
    const outcome = typeof outcomes === "function" ? outcomes(calls) : (outcomes[Math.min(calls, outcomes.length - 1)] as ResolveOutcome);
    calls += 1;
    return outcome;
  });
  const resolve = createCachedResolver(inner, { now: () => now, ...options });
  return { inner, resolve, advance: (ms: number) => void (now += ms) };
}

describe("createCachedResolver", () => {
  it("caches found answers for 30 s, then asks again", async () => {
    const { inner, resolve, advance } = setup([found]);
    await resolve({ slug: "acme" });
    advance(29_000);
    await resolve({ slug: "acme" });
    expect(inner).toHaveBeenCalledTimes(1);
    advance(1_500);
    await resolve({ slug: "acme" });
    expect(inner).toHaveBeenCalledTimes(2);
  });

  it("caches NOT FOUND too (unknown hosts must not hammer the API) but only ~10 s: a new domain goes live quickly", async () => {
    const { inner, resolve, advance } = setup((call) => (call < 2 ? notFound : found));
    expect(await resolve({ host: "nova.com.br" })).toEqual(notFound);
    advance(9_000);
    expect(await resolve({ host: "nova.com.br" })).toEqual(notFound);
    expect(inner).toHaveBeenCalledTimes(1);
    advance(1_500);
    expect(await resolve({ host: "nova.com.br" })).toEqual(notFound);
    expect(inner).toHaveBeenCalledTimes(2);
    advance(10_500);
    expect(await resolve({ host: "nova.com.br" })).toEqual(found);
  });

  it("a stale negative is never served as stale during failures", async () => {
    const { resolve, advance } = setup((call) => (call === 0 ? notFound : failed()));
    await resolve({ host: "x.com" });
    advance(11_000);
    expect((await resolve({ host: "x.com" })).status).toBe("error");
  });

  it("keys on host and slug together: one host's answer is never served for another", async () => {
    const other: ResolveOutcome = { status: "found", store: { slug: "outra", name: "Outra", mode: "custom_domain", customDomain: "b.com", redirectToSlug: null, externalFrontendUrl: null } };
    const { inner, resolve } = setup((call) => [found, other, notFound][call] ?? notFound);
    expect(await resolve({ host: "a.com" })).toEqual(found);
    expect(await resolve({ host: "b.com" })).toEqual(other);
    expect(await resolve({ slug: "a", host: "a.com" })).toEqual(notFound);
    expect(await resolve({ host: "a.com" })).toEqual(found);
    expect(await resolve({ host: "b.com" })).toEqual(other);
    expect(inner).toHaveBeenCalledTimes(3);
  });

  it("shares one request between concurrent lookups of the same key", async () => {
    const { inner, resolve } = setup([found]);
    await Promise.all([resolve({ slug: "acme" }), resolve({ slug: "acme" }), resolve({ slug: "acme" })]);
    expect(inner).toHaveBeenCalledTimes(1);
  });

  it("remembers failures only briefly, and honors Retry-After", async () => {
    const { inner, resolve, advance } = setup((call) => (call < 2 ? failed() : found));
    expect((await resolve({ slug: "x" })).status).toBe("error");
    advance(1_000);
    await resolve({ slug: "x" });
    expect(inner).toHaveBeenCalledTimes(1);
    advance(5_000);
    expect((await resolve({ slug: "x" })).status).toBe("error");
    advance(6_000);
    expect((await resolve({ slug: "x" })).status).toBe("found");

    const limited = setup([failed(40), found]);
    await limited.resolve({ slug: "y" });
    limited.advance(30_000);
    await limited.resolve({ slug: "y" });
    expect(limited.inner).toHaveBeenCalledTimes(1);
    limited.advance(11_000);
    expect((await limited.resolve({ slug: "y" })).status).toBe("found");
  });

  it("keeps serving the last good answer while the API is failing, up to the stale window", async () => {
    const { inner, resolve, advance } = setup((call) => (call === 0 ? found : failed()));
    await resolve({ slug: "acme" });
    advance(31_000);
    expect(await resolve({ slug: "acme" })).toEqual(found);
    expect(inner).toHaveBeenCalledTimes(2);
    advance(6_000);
    expect(await resolve({ slug: "acme" })).toEqual(found);
    advance(11 * 60_000);
    expect((await resolve({ slug: "acme" })).status).toBe("error");
  });

  it("is bounded: the oldest entries are dropped", async () => {
    const { inner, resolve } = setup([found], { maxEntries: 3 });
    for (const slug of ["a", "b", "c", "d", "e"]) await resolve({ slug });
    expect(inner).toHaveBeenCalledTimes(5);
    await resolve({ slug: "e" });
    expect(inner).toHaveBeenCalledTimes(5);
    await resolve({ slug: "a" });
    expect(inner).toHaveBeenCalledTimes(6);
  });
});
