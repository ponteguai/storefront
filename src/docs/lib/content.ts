import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import GithubSlugger from "github-slugger";
import { contentDir } from "./specs";

export interface DocFrontmatter {
  title: string;
  description: string;
}

export interface Doc extends DocFrontmatter {
  /** URL segments below /docs/, e.g. ["public-api", "overview"] */
  slug: string[];
  body: string;
  file: string;
}

export interface Heading {
  id: string;
  text: string;
  depth: 2 | 3;
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

export function readDocFile(file: string, docsRoot: string): Doc {
  const parsed = matter(fs.readFileSync(file, "utf8"));
  const data = parsed.data as Partial<DocFrontmatter>;
  const relative = path.relative(docsRoot, file).replace(/\\/g, "/").replace(/\.mdx$/, "");
  if (!data.title || !data.description) {
    throw new Error(`${relative}.mdx: frontmatter needs "title" and "description"`);
  }
  return {
    slug: relative.split("/"),
    title: data.title,
    description: data.description,
    body: parsed.content,
    file,
  };
}

export function loadDocsFrom(section: "docs" | "manual", dir: string = contentDir()): Doc[] {
  const root = path.join(dir, section);
  return walk(root)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => readDocFile(file, root))
    .sort((a, b) => a.slug.join("/").localeCompare(b.slug.join("/")));
}

/** The developer guides (English), `content/docs/**`. */
export const loadDocs = (dir?: string): Doc[] => loadDocsFrom("docs", dir);

/** The store owner's manual (pt-BR), `content/manual/**`. */
export const loadManual = (dir?: string): Doc[] => loadDocsFrom("manual", dir);

export function getDoc(slug: string[], docs: Doc[] = loadDocs()): Doc | undefined {
  const key = slug.join("/");
  return docs.find((doc) => doc.slug.join("/") === key);
}

/** Paths carry no trailing slash (the storefront does not use `trailingSlash`). */
export const docHref = (slug: string[]): string => `/docs/${slug.join("/")}`;
export const manualHref = (slug: string[]): string => `/manual/${slug.join("/")}`;

/** Removes fenced code blocks so their `#` comments are not mistaken for headings. */
export function stripFences(markdown: string): string {
  return markdown.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "");
}

/** Removes HTML tags until none is left, so nested input such as `<<b>script>` cannot leave a tag behind. */
const stripTags = (text: string): string => {
  let current = text;
  for (let previous = ""; previous !== current; ) {
    previous = current;
    current = current.replace(/<[^>]+>/g, "");
  }
  return current;
};

export const plainHeading = (text: string): string =>
  stripTags(
    text
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[`*]/g, ""),
  ).trim();

/** h2/h3 of a page with the same ids that rehype-slug generates (both use github-slugger). */
export function extractHeadings(markdown: string): Heading[] {
  const slugger = new GithubSlugger();
  const headings: Heading[] = [];
  for (const line of stripFences(markdown).split("\n")) {
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const depth = match[1]!.length;
    const text = plainHeading(match[2]!);
    const id = slugger.slug(text);
    if (depth === 2 || depth === 3) headings.push({ id, text, depth });
  }
  return headings;
}
