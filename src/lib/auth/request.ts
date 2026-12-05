import "server-only";

type HeaderSource = Headers | Record<string, string | string[] | undefined>;

function readHeader(headers: HeaderSource, name: string): string | undefined {
  if (headers instanceof Headers) return headers.get(name) ?? undefined;
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Client IP for rate limiting. Uses the first `x-forwarded-for` entry, which
 * is only trustworthy behind a proxy that sets it (e.g. Vercel). Without one,
 * every request shares the "local" bucket and the per-email limit still applies.
 */
export function getClientIp(headers: HeaderSource): string {
  const forwarded = readHeader(headers, "x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = readHeader(headers, "x-real-ip")?.trim();
  const ip = forwarded || realIp;
  return ip && ip.length <= 64 ? ip : "local";
}

/** User agent for the session record, trimmed to the schema's 512-character limit. */
export function getUserAgent(headers: HeaderSource): string | undefined {
  return readHeader(headers, "user-agent")?.slice(0, 512) || undefined;
}
