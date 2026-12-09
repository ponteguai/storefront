import path from "node:path";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { loadDocs } from "../lib/content";
import { loadSpec, type ApiName, type OpenApiDocument } from "../lib/specs";

/** The storefront repository root (src/docs/tests -> ../../..). */
export const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..");

export const docs = loadDocs();
/** Both spec copies are loaded for validation, but only `public` is published. */
export const specs: Record<ApiName, OpenApiDocument> = { public: loadSpec("public"), dashboard: loadSpec("dashboard") };

/** Compiles validators for the schemas of a spec's components, so samples can be checked against the real contract. */
export function schemaValidator(api: ApiName) {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  const id = `https://specs.test/${api}.json`;
  ajv.addSchema({ $id: id, components: specs[api].components });
  return (schemaName: string, value: unknown): string[] => {
    const isList = schemaName.endsWith("[]");
    const name = isList ? schemaName.slice(0, -2) : schemaName;
    if (!specs[api].components?.schemas?.[name]) return [`unknown schema ${name}`];
    const ref = { $ref: `${id}#/components/schemas/${name}` };
    const validate = ajv.compile(isList ? { type: "array", items: ref } : ref);
    return validate(value) ? [] : (validate.errors ?? []).map((error) => `${error.instancePath || "/"} ${error.message}`);
  };
}
