import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MANIFEST_FILE, checkSpecs, hashSpec, resolveApiRepo, syncSpecs, validateSpec } from "../../../scripts/docs/lib/specs.mjs";

const root = path.resolve(import.meta.dirname, "..", "..", "..");

const spec = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    openapi: "3.1.0",
    info: { title: "T", version: "1.0.0" },
    paths: { "/v1/public/ping": { get: { operationId: "ping", responses: { "200": { description: "ok" } } } } },
    ...extra,
  });

let work: string;
let apiRepo: string;
let contentDir: string;

function writeSource(name: "public" | "dashboard", text: string) {
  fs.mkdirSync(path.join(apiRepo, "openapi"), { recursive: true });
  fs.writeFileSync(path.join(apiRepo, "openapi", `${name}.json`), text);
}

beforeEach(() => {
  work = fs.mkdtempSync(path.join(import.meta.dirname, ".work-"));
  apiRepo = path.join(work, "api");
  contentDir = path.join(work, "content");
  writeSource("public", spec());
  writeSource("dashboard", spec());
});

afterEach(() => fs.rmSync(work, { recursive: true, force: true }));

describe("resolveApiRepo", () => {
  it("defaults to the sibling ponteguai-api folder and honors API_REPO_PATH", () => {
    expect(resolveApiRepo({}, root)).toBe(path.resolve(root, "..", "ponteguai-api"));
    expect(resolveApiRepo({ API_REPO_PATH: work }, root)).toBe(work);
    expect(resolveApiRepo({ API_REPO_PATH: "  " }, root)).toBe(path.resolve(root, "..", "ponteguai-api"));
  });
});

describe("syncSpecs", () => {
  it("copies both specs byte for byte and writes a manifest with hashes", () => {
    const result = syncSpecs({ apiRepo, contentDir });
    for (const name of ["public", "dashboard"]) {
      expect(fs.readFileSync(path.join(contentDir, "openapi", `${name}.json`), "utf8")).toBe(spec());
    }
    expect(result.public).toEqual({ sha256: hashSpec(spec()), version: "1.0.0", operations: 1 });
    const manifest = JSON.parse(fs.readFileSync(path.join(contentDir, "openapi", MANIFEST_FILE), "utf8"));
    expect(manifest.specs.dashboard.sha256).toBe(hashSpec(spec()));
  });

  it("fails with the path and the fix when a source spec is missing, and writes nothing", () => {
    fs.rmSync(path.join(apiRepo, "openapi", "dashboard.json"));
    expect(() => syncSpecs({ apiRepo, contentDir })).toThrowError(/dashboard\.json[\s\S]*API_REPO_PATH/);
    expect(fs.existsSync(path.join(contentDir, "openapi"))).toBe(false);
  });

  it("refuses specs that are not OpenAPI 3.1 or have operations without an operationId", () => {
    writeSource("public", spec({ openapi: "3.0.3" }));
    expect(() => syncSpecs({ apiRepo, contentDir })).toThrowError(/3\.1/);
    writeSource("public", JSON.stringify({ openapi: "3.1.0", info: { title: "T", version: "1" }, paths: { "/a": { get: {} } } }));
    expect(() => syncSpecs({ apiRepo, contentDir })).toThrowError(/no operationId/);
  });

  it("is idempotent and ignores line-ending differences when hashing", () => {
    expect(hashSpec("a\r\nb")).toBe(hashSpec("a\nb"));
    syncSpecs({ apiRepo, contentDir });
    expect(() => syncSpecs({ apiRepo, contentDir })).not.toThrow();
  });
});

describe("checkSpecs", () => {
  beforeEach(() => {
    syncSpecs({ apiRepo, contentDir });
  });

  it("passes right after a sync", () => {
    expect(checkSpecs({ apiRepo, contentDir }).errors).toEqual([]);
  });

  it("fails when a copy or the manifest is missing", () => {
    fs.rmSync(path.join(contentDir, "openapi", "public.json"));
    expect(checkSpecs({ apiRepo, contentDir }).errors.join("\n")).toMatch(/public\.json is missing[\s\S]*pnpm docs:sync-specs/);
    fs.rmSync(path.join(contentDir, "openapi", MANIFEST_FILE));
    expect(checkSpecs({ apiRepo, contentDir }).errors.join("\n")).toMatch(/manifest\.json is missing/);
  });

  it("fails when a copy was edited by hand", () => {
    fs.appendFileSync(path.join(contentDir, "openapi", "public.json"), "\n ");
    expect(checkSpecs({ apiRepo, contentDir }).errors.join("\n")).toMatch(/does not match manifest\.json/);
  });

  it("fails as stale when the API repository's file changed after the sync", () => {
    writeSource("dashboard", spec({ info: { title: "T", version: "1.1.0" } }));
    expect(checkSpecs({ apiRepo, contentDir }).errors.join("\n")).toMatch(/dashboard\.json is stale/);
  });

  it("only warns when the API repository is not reachable, unless the source is required", () => {
    fs.rmSync(apiRepo, { recursive: true });
    const lenient = checkSpecs({ apiRepo, contentDir });
    expect(lenient.errors).toEqual([]);
    expect(lenient.warnings).toHaveLength(2);
    expect(checkSpecs({ apiRepo, contentDir, requireSource: true }).errors).toHaveLength(2);
  });

  it("rejects a copy that is not valid JSON", () => {
    fs.writeFileSync(path.join(contentDir, "openapi", "public.json"), "{ nope");
    expect(checkSpecs({ apiRepo, contentDir }).errors.join("\n")).toMatch(/not valid JSON/);
  });
});

describe("validateSpec", () => {
  it("reports duplicated operationIds", () => {
    const doc = { openapi: "3.1.0", info: { title: "T", version: "1" }, paths: { "/a": { get: { operationId: "x" }, post: { operationId: "x" } } } };
    expect(validateSpec("t", JSON.stringify(doc)).errors.join()).toMatch(/duplicated operationId x/);
  });
});

describe("pnpm docs:sync-specs (CLI)", () => {
  it("exits 1 with a clear message when API_REPO_PATH has no specs", () => {
    const result = spawnSync(process.execPath, [path.join(root, "scripts", "docs", "sync-specs.mjs")], {
      env: { ...process.env, API_REPO_PATH: path.join(work, "nowhere") },
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/docs:sync-specs failed[\s\S]*Cannot find[\s\S]*API_REPO_PATH/);
  });
});

describe("the committed copies", () => {
  it("are valid and match their manifest", () => {
    const { errors } = checkSpecs({ apiRepo: path.join(work, "no-api-here"), contentDir: path.join(root, "content") });
    expect(errors).toEqual([]);
  });
});
