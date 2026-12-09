import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadConfig(hosts: string) {
  vi.resetModules();
  vi.stubEnv("IMAGE_OPTIMIZE_HOSTS", hosts);
  return (await import("../../next.config")).default;
}

describe("next.config images (IMAGE_OPTIMIZE_HOSTS)", () => {
  it("opens the optimizer only to the listed https hosts, e.g. the Supabase storage host", async () => {
    const config = await loadConfig("abcdefghijkl.supabase.co, cdn.example.com ,not a host,https://evil.example.com/x,*.wild.com");
    expect(config.images?.remotePatterns).toEqual([
      { protocol: "https", hostname: "abcdefghijkl.supabase.co" },
      { protocol: "https", hostname: "cdn.example.com" },
    ]);
    expect(config.env?.SF_IMAGE_HOSTS).toBe("abcdefghijkl.supabase.co,cdn.example.com");
  });

  it("never opens it to everything when the variable is empty", async () => {
    const config = await loadConfig("");
    expect(config.images?.remotePatterns).toEqual([]);
    expect(config.env?.SF_IMAGE_HOSTS).toBe("");
  });
});

describe("ProductImage", () => {
  async function render(src: string, hosts: string) {
    vi.resetModules();
    vi.stubEnv("SF_IMAGE_HOSTS", hosts);
    const { ProductImage } = await import("@/components/store/product-image");
    return renderToStaticMarkup(<ProductImage src={src} alt="Tênis" sizes="50vw" />);
  }

  it("renders a listed host through the optimizer and everything else as-is (unoptimized)", async () => {
    const supabase = "https://abcdefghijkl.supabase.co/storage/v1/object/public/products/a.webp";
    const optimized = await render(supabase, "abcdefghijkl.supabase.co");
    expect(optimized).toContain("/_next/image?url=");

    const unknown = await render("https://random-host.example.net/a.jpg", "abcdefghijkl.supabase.co");
    expect(unknown).toContain('src="https://random-host.example.net/a.jpg"');
    expect(unknown).not.toContain("/_next/image");

    const noHosts = await render(supabase, "");
    expect(noHosts).toContain(`src="${supabase}"`);
  });

  it("renders SVGs from a listed host unoptimized too", async () => {
    const html = await render("https://abcdefghijkl.supabase.co/storage/v1/object/public/products/logo.svg", "abcdefghijkl.supabase.co");
    expect(html).toContain('src="https://abcdefghijkl.supabase.co/storage/v1/object/public/products/logo.svg"');
  });

  it("shows a labelled placeholder without a photo", async () => {
    const { ProductImage } = await import("@/components/store/product-image");
    expect(renderToStaticMarkup(<ProductImage src={undefined} alt="Tênis" sizes="50vw" />)).toContain("(sem foto)");
  });
});
