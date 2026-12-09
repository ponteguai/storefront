import fs from "node:fs";
import path from "node:path";
import GithubSlugger from "github-slugger";
import { describe, expect, it } from "vitest";
import { loadManual, plainHeading, stripFences } from "../lib/content";
import { checkApiPaths, extractApiPaths, extractFences } from "../lib/samples";
import { docs, repoRoot, schemaValidator, specs } from "./helpers";

// docs-internal/ holds plain Markdown for the team: it is not published, but it must not drift from the contract either
const dir = path.join(repoRoot, "docs-internal");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".md")).sort() : [];
const read = (name: string) => fs.readFileSync(path.join(dir, name), "utf8");

/** Heading ids as GitHub renders them (every depth, duplicates get -1, -2...). */
function anchorsOf(markdown: string): Set<string> {
  const slugger = new GithubSlugger();
  const ids = new Set<string>();
  for (const line of stripFences(markdown).split("\n")) {
    const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) ids.add(slugger.slug(plainHeading(match[1]!)));
  }
  return ids;
}

describe("docs-internal/", () => {
  it("exists and contains Markdown files", () => {
    expect(fs.existsSync(dir), `${dir} is missing: the formerly internal pages live there`).toBe(true);
    expect(files.length, `no .md files in ${dir}`).toBeGreaterThan(0);
  });

  describe("API paths written in the pages exist in the public or dashboard spec", () => {
    for (const name of files) {
      it(name, () => {
        expect(checkApiPaths(extractApiPaths(read(name)), specs)).toEqual([]);
      });
    }
  });

  describe("JSON samples validate against the OpenAPI schemas", () => {
    const validate = schemaValidator("public");
    const validateDashboard = schemaValidator("dashboard");
    for (const name of files) {
      for (const fence of extractFences(read(name)).filter((candidate) => candidate.lang === "json" && /schema=\S+/.test(candidate.meta))) {
        const schema = /schema=(\S+)/.exec(fence.meta)![1]!;
        it(`${name}:${fence.line} ${schema}`, () => {
          const dashboard = schema.startsWith("dashboard:");
          const validator = dashboard ? validateDashboard : validate;
          expect(validator(dashboard ? schema.slice("dashboard:".length) : schema, JSON.parse(fence.code))).toEqual([]);
        });
      }
    }
  });

  describe("relative links point to existing files and headings", () => {
    for (const name of files) {
      it(name, () => {
        const text = read(name);
        const own = anchorsOf(text);
        const broken: string[] = [];
        for (const match of stripFences(text).matchAll(/\]\((?!https?:|mailto:|\/)([^)\s]*)\)/g)) {
          const target = match[1]!;
          const [rawPath, hash] = target.split("#") as [string, string | undefined];
          if (rawPath === "") {
            if (hash && !own.has(hash)) broken.push(target);
            continue;
          }
          const file = path.resolve(dir, decodeURIComponent(rawPath));
          if (!fs.existsSync(file)) {
            broken.push(target);
          } else if (hash && /\.mdx?$/.test(file) && !anchorsOf(fs.readFileSync(file, "utf8")).has(hash)) {
            broken.push(target);
          }
        }
        expect(broken).toEqual([]);
      });
    }
  });
});

describe("published pages do not point at unpublished ones", () => {
  it("has no page left under content/docs/internal", () => {
    const leftovers = docs.filter((doc) => doc.slug[0] === "internal").map((doc) => doc.slug.join("/"));
    expect(leftovers).toEqual([]);
  });

  it("no page of content/docs or content/manual mentions /docs/internal or /reference/dashboard", () => {
    const offenders = [...docs.map((doc) => ({ section: "docs", doc })), ...loadManual().map((doc) => ({ section: "manual", doc }))]
      .filter(({ doc }) => /\/docs\/internal(?![\w-])|\/reference\/dashboard(?![\w-])/.test(doc.body))
      .map(({ section, doc }) => `${section}/${doc.slug.join("/")}`);
    expect(offenders).toEqual([]);
  });
});
