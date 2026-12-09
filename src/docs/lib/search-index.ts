import GithubSlugger from "github-slugger";
import { docHref, manualHref, plainHeading, type Doc } from "./content";
import type { SearchEntry } from "./search-core";
import { API_TITLES, listOperations, type ApiName, type OpenApiDocument } from "./specs";

/** Markdown/MDX to searchable plain text (code is kept: people search for header and field names). */
export function toPlainText(markdown: string): string {
  return markdown
    .replace(/^(```|~~~)[^\n]*$/gm, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\|?[\s:|-]{3,}\|?$/gm, " ")
    .replace(/[`*_>|#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSections(body: string): { heading: string; anchor: string; text: string }[] {
  const sections: { heading: string; anchor: string; text: string }[] = [];
  let current = { heading: "", anchor: "", lines: [] as string[] };
  const flush = () => sections.push({ heading: current.heading, anchor: current.anchor, text: toPlainText(current.lines.join("\n")) });
  let inFence = false;
  const slugger = new GithubSlugger();
  for (const line of body.split("\n")) {
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    const match = !inFence && /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      flush();
      const heading = plainHeading(match[2]!);
      current = { heading, anchor: slugger.slug(heading), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  flush();
  return sections.filter((section) => section.text !== "");
}

const GROUPS: Record<string, string> = {
  "public-api": "Public API",
  storefront: "Storefront",
  mcp: "MCP server",
};

export function buildSearchIndex(docs: Doc[], specs: Partial<Record<ApiName, OpenApiDocument>>, manual: Doc[] = []): SearchEntry[] {
  const entries: SearchEntry[] = [];
  const add = (list: Doc[], href: (slug: string[]) => string, groupOf: (doc: Doc) => string) => {
    for (const doc of list) {
      const group = groupOf(doc);
      const base = href(doc.slug);
      for (const [index, section] of splitSections(doc.body).entries()) {
        entries.push({
          id: `${base}#${section.anchor || `intro-${index}`}`,
          title: doc.title,
          heading: section.heading || doc.title,
          text: section.heading ? section.text : `${doc.description} ${section.text}`,
          url: section.anchor ? `${base}#${section.anchor}` : base,
          group,
        });
      }
    }
  };
  add(docs, docHref, (doc) => GROUPS[doc.slug[0]!] ?? "Guides");
  add(manual, manualHref, () => "Manual do lojista");
  for (const [api, spec] of Object.entries(specs) as [ApiName, OpenApiDocument][]) {
    for (const operation of listOperations(spec)) {
      entries.push({
        id: `reference:${api}:${operation.operationId}`,
        title: API_TITLES[api],
        heading: `${operation.method} ${operation.path}`,
        text: `${operation.operationId} ${operation.summary} ${operation.tag}`,
        url: `/reference/${api}#op-${operation.operationId}`,
        group: "API reference",
      });
    }
  }
  return entries;
}
