/** Only attach private app credentials to this app's own API. */
export function isOwnApi(input: string, locationHref: string): boolean {
  try {
    const base = new URL(locationHref);
    const url = new URL(input, base);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === base.origin && url.pathname.startsWith("/api/");
  } catch { return false; }
}
