// Only the configured development loopback origin gets an equivalent hostname.
// Production, protocols, ports and unrelated sites remain exact matches.
export function webOrigins(origin: string, production: boolean): string[] {
  const allowed = new Set([new URL(origin).origin]);
  const parsed = new URL(origin);
  if (!production && ['localhost', '127.0.0.1'].includes(parsed.hostname)) {
    parsed.hostname = parsed.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
    allowed.add(parsed.origin);
  }
  return [...allowed];
}
