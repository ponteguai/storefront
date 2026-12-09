import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { contentDir } from "@/docs/lib/specs";

export const dynamic = "force-static";
export const dynamicParams = false;

// Only the public contract is published (the dashboard.json copy under content/openapi is for validation only)
const FILES = ["public.json"];

export function generateStaticParams() {
  return FILES.map((file) => ({ file }));
}

/** Serves the synced OpenAPI copies (also what the interactive reference loads). */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!FILES.includes(file)) return new NextResponse("Not found", { status: 404 });
  const body = fs.readFileSync(path.join(contentDir(), "openapi", file), "utf8");
  return new NextResponse(body, { headers: { "content-type": "application/json; charset=utf-8" } });
}
