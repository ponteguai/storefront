// Shared by `pnpm docs:sync-specs`, `pnpm docs:check-specs` and the tests.
// Plain ESM with no dependencies so it runs before `pnpm install` has produced anything else.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const SPECS = [
  { name: 'public', file: 'public.json' },
  { name: 'dashboard', file: 'dashboard.json' },
];

export const MANIFEST_FILE = 'manifest.json';
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

export class SpecError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SpecError';
  }
}

/**
 * Where the API repository lives: `API_REPO_PATH`, or the sibling folder `..\ponteguai-api` of the storefront repository.
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 */
export function resolveApiRepo(env = process.env, cwd = process.cwd()) {
  const configured = env.API_REPO_PATH?.trim();
  return path.resolve(cwd, configured ? configured : path.join('..', 'ponteguai-api'));
}

/** Hash of the text with normalized line endings, so a CRLF checkout on Windows still matches. */
export function hashSpec(text) {
  return createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
}

export function operationsOf(spec) {
  const operations = [];
  for (const [route, item] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = item?.[method];
      if (operation) operations.push({ method: method.toUpperCase(), path: route, operation });
    }
  }
  return operations;
}

/** Returns the parsed spec and a list of problems that make it unusable for the site. */
export function validateSpec(name, text) {
  const errors = [];
  let spec;
  try {
    spec = JSON.parse(text);
  } catch (error) {
    return { spec: undefined, errors: [`${name}: not valid JSON (${error.message})`] };
  }
  if (typeof spec?.openapi !== 'string' || !spec.openapi.startsWith('3.1')) {
    errors.push(`${name}: "openapi" must be a 3.1.x version, got ${JSON.stringify(spec?.openapi)}`);
  }
  if (!spec?.info?.title || !spec?.info?.version) errors.push(`${name}: info.title and info.version are required`);
  const operations = operationsOf(spec ?? {});
  if (operations.length === 0) errors.push(`${name}: the spec has no operations`);
  const seen = new Set();
  for (const { method, path: route, operation } of operations) {
    if (!operation.operationId) errors.push(`${name}: ${method} ${route} has no operationId`);
    else if (seen.has(operation.operationId)) errors.push(`${name}: duplicated operationId ${operation.operationId}`);
    else seen.add(operation.operationId);
  }
  return { spec, errors };
}

function readSource(apiRepo, file) {
  const source = path.join(apiRepo, 'openapi', file);
  if (!existsSync(source)) {
    throw new SpecError(
      `Cannot find ${source}.\n` +
        `Set API_REPO_PATH to your ponteguai-api checkout (default: ..\\ponteguai-api) and make sure it has ` +
        `openapi\\${file} (the API runs \`pnpm openapi:export\` to produce it).`,
    );
  }
  return readFileSync(source, 'utf8');
}

/**
 * Copies the specs from the API repository into `content/openapi/` and writes the manifest.
 * @param {{ apiRepo: string, contentDir: string }} options
 * @returns {Record<string, { sha256: string, version: string, operations: number }>}
 */
export function syncSpecs({ apiRepo, contentDir }) {
  const target = path.join(contentDir, 'openapi');
  /** @type {Record<string, { sha256: string, version: string, operations: number }>} */
  const specs = {};
  /** @type {Record<string, string>} */
  const texts = {};
  const problems = [];
  for (const { name, file } of SPECS) {
    const text = readSource(apiRepo, file);
    const { spec, errors } = validateSpec(name, text);
    problems.push(...errors);
    texts[file] = text;
    if (spec) specs[name] = { sha256: hashSpec(text), version: spec.info.version, operations: operationsOf(spec).length };
  }
  if (problems.length > 0) throw new SpecError(`Refusing to copy invalid specs:\n- ${problems.join('\n- ')}`);
  mkdirSync(target, { recursive: true });
  for (const { file } of SPECS) writeFileSync(path.join(target, file), texts[file]);
  writeFileSync(path.join(target, MANIFEST_FILE), `${JSON.stringify({ source: 'ponteguai-api/openapi', specs }, null, 2)}\n`);
  return specs;
}

/**
 * Verifies that the committed copies exist, are valid, were not edited by hand and, when the API repository is
 * reachable, that they are not older than its files. Returns `{ errors, warnings }`.
 */
export function checkSpecs({ apiRepo, contentDir, requireSource = false }) {
  const target = path.join(contentDir, 'openapi');
  const errors = [];
  const warnings = [];
  const fix = 'Run `pnpm docs:sync-specs` (it copies them from the API repository; set API_REPO_PATH if it is not at ..\\ponteguai-api).';
  let manifest;
  const manifestPath = path.join(target, MANIFEST_FILE);
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch {
      errors.push(`content/openapi/${MANIFEST_FILE} is not valid JSON. ${fix}`);
    }
  } else {
    errors.push(`content/openapi/${MANIFEST_FILE} is missing. ${fix}`);
  }
  for (const { name, file } of SPECS) {
    const copy = path.join(target, file);
    if (!existsSync(copy)) {
      errors.push(`content/openapi/${file} is missing. ${fix}`);
      continue;
    }
    const text = readFileSync(copy, 'utf8');
    errors.push(...validateSpec(name, text).errors.map((message) => `${message}. ${fix}`));
    const hash = hashSpec(text);
    const recorded = manifest?.specs?.[name]?.sha256;
    if (manifest && recorded !== hash) {
      errors.push(`content/openapi/${file} does not match ${MANIFEST_FILE}: it was edited by hand or the sync was interrupted. ${fix}`);
    }
    const source = path.join(apiRepo, 'openapi', file);
    if (existsSync(source)) {
      if (hashSpec(readFileSync(source, 'utf8')) !== hash) {
        errors.push(`content/openapi/${file} is stale: ${source} has changed. ${fix}`);
      }
    } else if (requireSource) {
      errors.push(`Cannot compare content/openapi/${file} with the API repository: ${source} does not exist.`);
    } else {
      warnings.push(`${source} not found: freshness against the API repository was not checked (only the integrity of the copy).`);
    }
  }
  return { errors, warnings };
}
