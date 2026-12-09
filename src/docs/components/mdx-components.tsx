import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import type { AnchorHTMLAttributes, ComponentProps, ComponentPropsWithoutRef, ReactNode } from "react";
import type { MDXComponents } from "mdx/types";
import { highlight } from "@/docs/lib/highlight";
import { contentDir } from "@/docs/lib/specs";
import { Callout, type Locale } from "./callout";
import { CodeFigure } from "./code-figure";
import { Endpoint } from "./endpoint";
import { Mermaid } from "./mermaid";
import { SecurityContact } from "./security-contact";

function Anchor({ href = "", children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <Link href={href} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}

function Pre(props: ComponentPropsWithoutRef<"pre"> & { "data-mermaid"?: string; "data-title"?: string; locale?: Locale }) {
  const { "data-mermaid": mermaid, "data-title": title, locale, ...rest } = props;
  if (mermaid) return <Mermaid chart={mermaid} />;
  return (
    <CodeFigure title={title} locale={locale}>
      <pre {...rest} tabIndex={0} />
    </CodeFigure>
  );
}

function Table(props: ComponentPropsWithoutRef<"table">) {
  return (
    <div className="my-5 overflow-x-auto">
      <table {...props} />
    </div>
  );
}

/** Embeds a file of `content/snippets/` (a real, type-checked and tested source file) as a highlighted block. */
async function CodeFile({ file, lang = "ts", title }: { file: string; lang?: string; title?: string }): Promise<ReactNode> {
  const snippets = path.join(contentDir(), "snippets");
  const full = path.resolve(snippets, file);
  if (!full.startsWith(snippets + path.sep)) throw new Error(`<CodeFile file="${file}" /> must live in content/snippets`);
  const html = await highlight(fs.readFileSync(full, "utf8").trimEnd(), lang);
  return (
    <CodeFigure title={title ?? file}>
      <div className="[&>pre]:m-0" dangerouslySetInnerHTML={{ __html: html.replace("<pre ", '<pre tabindex="0" ') }} />
    </CodeFigure>
  );
}

export const mdxComponents: MDXComponents = {
  a: Anchor,
  pre: Pre,
  table: Table,
  Callout,
  Endpoint,
  CodeFile,
  SecurityContact,
};

/** Components for a page language: the manual (pt-BR) gets Portuguese callout titles and code-block labels. */
export function componentsFor(locale: Locale): MDXComponents {
  if (locale === "en") return mdxComponents;
  return {
    ...mdxComponents,
    pre: (props) => <Pre {...props} locale={locale} />,
    Callout: (props: ComponentProps<typeof Callout>) => <Callout locale={locale} {...props} />,
  };
}
