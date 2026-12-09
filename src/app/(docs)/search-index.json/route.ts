import { NextResponse } from "next/server";
import { loadDocs, loadManual } from "@/docs/lib/content";
import { buildSearchIndex } from "@/docs/lib/search-index";
import { loadSpec } from "@/docs/lib/specs";

export const dynamic = "force-static";

export function GET() {
  const index = buildSearchIndex(loadDocs(), { public: loadSpec("public") }, loadManual());
  return NextResponse.json(index);
}
