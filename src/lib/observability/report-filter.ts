/** Which errors are worth a Sentry event: bugs and outages only, never normal operation. Runtime-neutral. */

export type SentryRuntime = "server" | "edge" | "browser";

// Digests of the errors Next.js throws for control flow (redirect(), notFound(), forbidden(), client-side bailout)
const CONTROL_FLOW_DIGEST = /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|BAILOUT_TO_CLIENT_SIDE_RENDERING)\b/;
const CONTROL_FLOW_MESSAGE = /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK)\b/;
const ABORTED_MESSAGE = /\baborted\b|\babort(?:ed)? signal\b/i;

type Loose = Record<string, unknown>;

function describe(error: unknown): { name: string; message: string; digest: string; status: unknown; code: string } {
  if (typeof error === "string") return { name: "", message: error, digest: "", status: undefined, code: "" };
  const source: Loose = error !== null && typeof error === "object" ? (error as Loose) : {};
  const text = (value: unknown): string => (typeof value === "string" ? value : "");
  return { name: text(source.name), message: text(source.message), digest: text(source.digest), status: source.status, code: text(source.code) };
}

/**
 * False for: Next.js redirect / not-found control flow, aborted requests (navigation away, unmounted fetches), and
 * `ApiError`s the buyer caused (4xx). A request that never got an answer (`ApiError` status 0: network, timeout) is the
 * buyer's connection in a browser, but an outage when a server render cannot reach the API, so only servers report it.
 */
export function shouldReportError(error: unknown, runtime: SentryRuntime): boolean {
  const { name, message, digest, status, code } = describe(error);
  if (CONTROL_FLOW_DIGEST.test(digest) || CONTROL_FLOW_MESSAGE.test(message)) return false;
  if (name === "AbortError" || code === "ABORT_ERR" || code === "aborted" || ABORTED_MESSAGE.test(message)) return false;
  if (name === "ApiError" && typeof status === "number") {
    if (status >= 400 && status < 500) return false;
    if (status === 0) return runtime !== "browser";
  }
  return true;
}

/** `beforeSend` decision: the original exception when the SDK kept it, else what the event itself says. */
export function shouldReportEvent(event: object, originalException: unknown, runtime: SentryRuntime): boolean {
  if (originalException !== undefined && originalException !== null) return shouldReportError(originalException, runtime);
  const first = (((event as Loose).exception as Loose | undefined)?.values as Loose[] | undefined)?.[0];
  if (!first) return true;
  return shouldReportError({ name: first.type, message: first.value }, runtime);
}
