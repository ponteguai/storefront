import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import type { MDXContent } from "mdx/types";
import type { Locale } from "@/docs/components/callout";
import { componentsFor } from "@/docs/components/mdx-components";
import { getRehypePlugins, remarkPlugins } from "./mdx-plugins";

/** Compiles an MDX document (trusted, repository content) and renders it with the site's components. */
export async function MdxBody({ source, locale = "en" }: { source: string; locale?: Locale }) {
  const { default: Content } = (await evaluate(source, {
    ...(runtime as object),
    remarkPlugins,
    rehypePlugins: await getRehypePlugins(),
  } as Parameters<typeof evaluate>[1])) as { default: MDXContent };
  return <Content components={componentsFor(locale)} />;
}
