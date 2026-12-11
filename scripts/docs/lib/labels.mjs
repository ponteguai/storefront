// Shared by `pnpm docs:check-labels` and its unit tests. Plain ESM with no dependencies.
//
// Convention in the manual: a label shown by the dashboard is written as **«Texto do botão»** (bold, between guillemets).
// `pnpm docs:check-labels` verifies that every such label exists, literally, in the dashboard sources.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const LABEL = /\*\*«([^»\n]+)»\*\*/g;

/**
 * Labels marked in a Markdown/MDX text, with their line numbers.
 * @param {string} markdown
 * @returns {{ label: string, line: number }[]}
 */
export function extractLabels(markdown) {
  /** @type {{ label: string, line: number }[]} */
  const found = [];
  markdown.split('\n').forEach((text, index) => {
    for (const match of text.matchAll(LABEL)) found.push({ label: match[1].trim(), line: index + 1 });
  });
  return found;
}

const collapse = (text) => text.replace(/\s+/g, ' ');
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether the label appears as a whole UI text: delimited by quotes, a template string or JSX tags, so that a short
 * label such as "Salvar" does not match inside "Salvar alterações" or an identifier. JSX text that follows a closing
 * expression brace (`{pending ? <Spinner /> : <Icon />} Salvar`) counts as well.
 * @param {string} haystack whitespace-collapsed sources
 * @param {string} label
 */
function appearsAsText(haystack, label) {
  const pattern = new RegExp(`(?:^|["'\`>“”{}(\\[]\\s?)${escapeRegExp(collapse(label))}(?:\\s?["'\`<“”})\\]]|$)`);
  return pattern.test(haystack);
}

/**
 * Labels that do not appear in the haystack (the dashboard sources).
 * @param {string[]} labels
 * @param {string} haystack
 */
export function findMissingLabels(labels, haystack) {
  const text = collapse(haystack);
  return [...new Set(labels)].filter((label) => !appearsAsText(text, label));
}

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === 'node_modules' || name === '.next') return [];
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/**
 * Text of every non-test source file of the dashboard (`src/**`), or null when the repository is not there.
 * @param {string} dashboardRoot
 * @returns {string | null}
 */
export function readDashboardSources(dashboardRoot) {
  const src = path.join(dashboardRoot, 'src');
  if (!existsSync(src)) return null;
  return walk(src)
    .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.(test|spec)\./.test(file) && !file.includes(`${path.sep}test${path.sep}`))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
}

/**
 * Where the dashboard repository lives: `DASHBOARD_REPO_PATH`, or the sibling folder `..\ponteguai-dashboard`.
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 */
export function resolveDashboardRepo(env = process.env, cwd = process.cwd()) {
  const configured = env.DASHBOARD_REPO_PATH?.trim();
  return path.resolve(cwd, configured ? configured : path.join('..', 'ponteguai-dashboard'));
}

/**
 * Checks every marked label of the manual pages against the dashboard sources.
 * @param {{ manualDir: string, dashboardRoot: string }} options
 * @returns {{ skipped: boolean, total: number, missing: { file: string, line: number, label: string }[] }}
 */
export function checkManualLabels({ manualDir, dashboardRoot }) {
  const haystack = readDashboardSources(dashboardRoot);
  const files = walk(manualDir).filter((file) => file.endsWith('.mdx'));
  /** @type {{ file: string, line: number, label: string }[]} */
  const all = [];
  for (const file of files) {
    for (const { label, line } of extractLabels(readFileSync(file, 'utf8'))) {
      all.push({ file: path.relative(manualDir, file).replace(/\\/g, '/'), line, label });
    }
  }
  if (haystack === null) return { skipped: true, total: all.length, missing: [] };
  const missing = new Set(findMissingLabels(all.map((entry) => entry.label), haystack));
  return { skipped: false, total: all.length, missing: all.filter((entry) => missing.has(entry.label)) };
}
