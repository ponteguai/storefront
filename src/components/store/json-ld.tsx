import { serializeJsonLd } from "@/lib/json-ld";

/** Structured data for crawlers. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
