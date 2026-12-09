import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("vercel.json", () => {
  const config = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8")) as Record<string, unknown>;

  it("is a Next.js project with its functions in São Paulo", () => {
    expect(config.framework).toBe("nextjs");
    expect(config.regions).toEqual(["gru1"]);
  });

  it("does not need cron jobs or routing overrides (security headers live in next.config.ts)", () => {
    for (const key of ["crons", "headers", "rewrites", "redirects", "routes"]) expect(config, key).not.toHaveProperty(key);
  });
});

describe("next.config.ts output mode", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is standalone for Docker / self-hosting and left to Vercel's own output on Vercel", async () => {
    vi.stubEnv("VERCEL", "");
    vi.resetModules();
    expect((await import("../../next.config")).default.output).toBe("standalone");

    vi.stubEnv("VERCEL", "1");
    vi.resetModules();
    expect((await import("../../next.config")).default.output).toBeUndefined();
  });
});
