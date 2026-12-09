import fs from "node:fs";
import path from "node:path";

export type ApiName = "public" | "dashboard";

export interface OpenApiOperation {
  operationId: string;
  summary?: string;
  description?: string;
  tags?: string[];
  responses?: Record<string, unknown>;
  "x-required-permission"?: string;
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  tags?: { name: string; description?: string }[];
  paths: Record<string, Record<string, unknown>>;
  components?: { schemas?: Record<string, unknown>; [key: string]: unknown };
  [key: string]: unknown;
}

export interface OperationInfo {
  method: string;
  path: string;
  operationId: string;
  summary: string;
  tag: string;
  permission?: string;
  deprecated: boolean;
}

export const API_TITLES: Record<ApiName, string> = {
  public: "Public storefront API",
  dashboard: "Dashboard API",
};

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;

export const contentDir = (): string => path.join(process.cwd(), "content");

export function loadSpec(name: ApiName, dir: string = contentDir()): OpenApiDocument {
  const file = path.join(dir, "openapi", `${name}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`Missing ${file}. Run \`pnpm docs:sync-specs\` (see src/docs/README.md).`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as OpenApiDocument;
}

export function listOperations(spec: OpenApiDocument): OperationInfo[] {
  const operations: OperationInfo[] = [];
  for (const [route, item] of Object.entries(spec.paths)) {
    for (const method of METHODS) {
      const operation = item[method] as OpenApiOperation | undefined;
      if (!operation) continue;
      operations.push({
        method: method.toUpperCase(),
        path: route,
        operationId: operation.operationId,
        summary: operation.summary ?? "",
        tag: operation.tags?.[0] ?? "Other",
        permission: operation["x-required-permission"],
        deprecated: Boolean((operation as { deprecated?: boolean }).deprecated),
      });
    }
  }
  return operations;
}

export function findOperation(spec: OpenApiDocument, operationId: string): OperationInfo | undefined {
  return listOperations(spec).find((operation) => operation.operationId === operationId);
}

/** `/v1/public/stores/{slug}/products` -> a regex that accepts any single segment where a parameter is. */
function templateToRegex(template: string): RegExp {
  const escaped = template
    .split(/(\{[^}]+\})/)
    .map((part) => (/^\{[^}]+\}$/.test(part) ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`^${escaped}$`);
}

/** Does a concrete (or placeholder-style) path of a code sample belong to the spec? Returns the matched template(s). */
export function matchSpecPaths(spec: OpenApiDocument, samplePath: string): string[] {
  return Object.keys(spec.paths).filter((template) => templateToRegex(template).test(samplePath));
}

export function hasMethod(spec: OpenApiDocument, template: string, method: string): boolean {
  return Boolean(spec.paths[template]?.[method.toLowerCase()]);
}
