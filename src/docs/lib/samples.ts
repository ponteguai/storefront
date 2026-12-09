import type { OpenApiDocument } from "./specs";
import { hasMethod, matchSpecPaths } from "./specs";

export interface Fence {
  lang: string;
  meta: string;
  code: string;
  line: number;
}

/** Fenced code blocks of a Markdown/MDX body (``` or ~~~). */
export function extractFences(markdown: string): Fence[] {
  const fences: Fence[] = [];
  const pattern = /^(```|~~~)([\w-]*)([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm;
  for (let match = pattern.exec(markdown); match; match = pattern.exec(markdown)) {
    fences.push({
      lang: match[2] ?? "",
      meta: (match[3] ?? "").trim(),
      code: match[4] ?? "",
      line: markdown.slice(0, match.index).split("\n").length,
    });
  }
  return fences;
}

export interface ApiPathUse {
  /** The text as written, e.g. /v1/public/stores/${SLUG}/products */
  raw: string;
  /** Placeholders replaced by `x`, query string removed. */
  path: string;
  method?: string;
}

const PATH_TOKEN = /\/v1\/(?:\$\{[^}\s]*\}|\{[^}\s]*\}|<[^>\s]*>|[A-Za-z0-9_\-./:$%~*])*/g;
const METHOD_BEFORE = /(?:^|[\s`(])(?:-X\s+)?(GET|POST|PUT|PATCH|DELETE)\s+(?:\S*?)$/;

/** Placeholders written in any common style ({id}, ${id}, <id>, :id, $ID) become one path segment. */
export function normalizeSamplePath(raw: string): string {
  return raw
    .replace(/\$\{[^}]*\}|\{[^}]*\}|<[^>]*>/g, "x")
    .replace(/\/:[A-Za-z]\w*/g, "/x")
    .replace(/\/\$[A-Za-z_]\w*/g, "/x")
    .replace(/[.:,]+$/, "");
}

/** Every `/v1/...` path mentioned in the text, with the HTTP method written right before it when there is one. */
export function extractApiPaths(markdown: string): ApiPathUse[] {
  const uses: ApiPathUse[] = [];
  for (const line of markdown.split("\n")) {
    for (const match of line.matchAll(PATH_TOKEN)) {
      const raw = match[0];
      if (raw.includes("*") || raw.endsWith("...")) continue; // a wildcard such as /v1/public/*, or an elided path
      const before = line.slice(Math.max(0, (match.index ?? 0) - 60), match.index);
      const method = METHOD_BEFORE.exec(before)?.[1];
      uses.push({ raw, path: normalizeSamplePath(raw), method });
    }
  }
  return uses;
}

/** Routes the API serves that are not part of the OpenAPI files. */
export const NOT_IN_SPEC = new Set(["/v1", "/v1/", "/v1/public", "/v1/public/", "/v1/public/openapi.json", "/v1/openapi.json"]);

export interface PathProblem {
  raw: string;
  reason: string;
}

export function checkApiPaths(uses: ApiPathUse[], specs: { public: OpenApiDocument; dashboard: OpenApiDocument }): PathProblem[] {
  const problems: PathProblem[] = [];
  for (const use of uses) {
    if (NOT_IN_SPEC.has(use.path)) continue;
    const api = use.path.startsWith("/v1/public/") ? specs.public : specs.dashboard;
    const templates = matchSpecPaths(api, use.path);
    if (templates.length === 0) {
      problems.push({ raw: use.raw, reason: `${use.path} is not a path of the ${api === specs.public ? "public" : "dashboard"} spec` });
    } else if (use.method && !templates.some((template) => hasMethod(api, template, use.method!))) {
      problems.push({ raw: use.raw, reason: `${use.method} is not an operation of ${templates.join(", ")}` });
    }
  }
  return problems;
}
