import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOCS_SEGMENTS, RESERVED_SLUGS, parseSlug } from "@/lib/tenancy/hosts";

const routesDir = path.resolve(import.meta.dirname, "..", "..", "app", "(docs)");
// Files that are part of the route tree but do not add a URL segment
const FRAMEWORK_FILES = new Set(["layout", "page", "not-found", "loading", "error", "template", "default"]);
const GENERATED_FILES: Record<string, string> = { sitemap: "sitemap.xml", robots: "robots.txt" };

/** First URL segments served by src/app/(docs). */
function routeSegments(): string[] {
  return fs
    .readdirSync(routesDir, { withFileTypes: true })
    .flatMap((entry) => {
      if (entry.isDirectory()) return entry.name.startsWith("(") ? [] : [entry.name];
      const { name: base } = path.parse(entry.name);
      if (FRAMEWORK_FILES.has(base)) return [];
      return [GENERATED_FILES[base] ?? entry.name];
    })
    .sort();
}

describe("documentation routes vs the store slugs", () => {
  it("every top-level route of (docs) is listed in DOCS_SEGMENTS, and the other way round", () => {
    expect(routeSegments()).toEqual([...DOCS_SEGMENTS].sort());
  });

  it("no segment can be a store slug", () => {
    for (const segment of DOCS_SEGMENTS) expect(parseSlug(segment), segment).toBeNull();
  });

  it("the directory-style segments are reserved slugs (keep them in sync with the API's RESERVED_SLUGS)", () => {
    for (const segment of DOCS_SEGMENTS) {
      if (!segment.includes(".")) expect(RESERVED_SLUGS.has(segment), segment).toBe(true);
    }
  });
});
