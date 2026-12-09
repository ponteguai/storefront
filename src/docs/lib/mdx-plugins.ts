import type { Element, Root } from "hast";
import type { CompileOptions } from "@mdx-js/mdx";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import type { ShikiTransformer } from "shiki";
import { visit } from "unist-util-visit";
import { getHighlighter, shikiOptions } from "./highlight";

const textOf = (node: Element): string =>
  node.children.map((child) => (child.type === "text" ? child.value : child.type === "element" ? textOf(child) : "")).join("");

/**
 * Turns ```mermaid fences into `<pre data-mermaid="...">` so that the syntax highlighter leaves them alone and the
 * `pre` component renders the client-side diagram (the source stays in the HTML for readers without JavaScript).
 */
export function rehypeMermaid() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "pre") return;
      const code = node.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      const classes = (code?.properties?.className as string[] | undefined) ?? [];
      if (!code || !classes.includes("language-mermaid")) return;
      node.properties = { "data-mermaid": textOf(code).trim() };
      node.children = [];
    });
  };
}

/** Lets a fence carry a file name: ```ts title="storefront.ts" */
export const titleFromMeta: ShikiTransformer = {
  pre(node) {
    const raw = this.options.meta?.__raw ?? "";
    const title = /title="([^"]+)"/.exec(raw)?.[1];
    if (title) node.properties["data-title"] = title;
  },
};

export const remarkPlugins: NonNullable<CompileOptions["remarkPlugins"]> = [remarkGfm];

export async function getRehypePlugins(): Promise<NonNullable<CompileOptions["rehypePlugins"]>> {
  const highlighter = await getHighlighter();
  return [
    rehypeMermaid,
    rehypeSlug,
    [rehypeAutolinkHeadings, { behavior: "wrap", properties: { className: ["heading-anchor"] } }],
    [rehypeShikiFromHighlighter, highlighter, { ...shikiOptions, transformers: [titleFromMeta] }],
  ];
}
