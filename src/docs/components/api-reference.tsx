"use client";

import dynamic from "next/dynamic";
import { useIsDark } from "./theme";

interface Props {
  specUrl: string;
  serverUrl: string;
  title: string;
}

const Reference = dynamic(() => import("./scalar-reference"), {
  ssr: false,
  loading: () => (
    <p role="status" className="p-6 text-sm text-slate-600 dark:text-slate-400">
      Loading the interactive reference…
    </p>
  ),
});

/** Interactive OpenAPI viewer (Scalar), loaded in the browser only. The endpoint list above it works without JavaScript. */
export function ApiReference({ specUrl, serverUrl, title }: Props) {
  const dark = useIsDark();
  return (
    <div className="scalar-host overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800" aria-label={`${title}, interactive reference`}>
      <Reference specUrl={specUrl} serverUrl={serverUrl} dark={dark} />
    </div>
  );
}
