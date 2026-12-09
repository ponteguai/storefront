/** Hostnames allowed through the next/image optimizer; set at build time from IMAGE_OPTIMIZE_HOSTS (see next.config.ts). */
const optimizedHosts = new Set((process.env.SF_IMAGE_HOSTS ?? "").split(",").filter(Boolean));

/**
 * Only https images from listed hosts (e.g. the platform's storage host `<project>.supabase.co`) use the optimizer.
 * Everything else renders unoptimized, which always works. SVGs are never optimized: the optimizer rejects them
 * (they are rendered as-is, inside an <img>, where they cannot run script).
 */
export function isOptimizableImage(url: string, hosts: ReadonlySet<string> = optimizedHosts): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !hosts.has(parsed.hostname.toLowerCase())) return false;
    return !/\.svgz?$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}
