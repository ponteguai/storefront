import { siteConfig } from "@/docs/lib/site";

/** Shows the configured private reporting channel, or says clearly that none is configured yet. */
export function SecurityContact() {
  const url = siteConfig.securityContactUrl;
  return (
    <p>
      <strong>Reporting channel: </strong>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>
      ) : (
        <span>not configured in this build (set NEXT_PUBLIC_SECURITY_CONTACT_URL).</span>
      )}
    </p>
  );
}
