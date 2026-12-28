/**
 * The caller's address, for rate limiting.
 *
 * Vercel sets x-real-ip itself and drops whatever the client sent. Elsewhere the
 * last x-forwarded-for entry is the one added by the nearest proxy; the entries
 * before it can be forged. Self-hosting therefore needs a proxy that sets it.
 */
export function clientIp(headers: Headers): string {
  const ip = process.env.VERCEL
    ? headers.get("x-real-ip")
    : headers.get("x-forwarded-for")?.split(",").at(-1);
  return ip ? networkOf(ip.trim()) : "unknown";
}

/** One IPv6 customer holds at least a /64, so that is what counts as a caller. */
function networkOf(ip: string): string {
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;

  const [head, tail] = ip.toLowerCase().split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const after = tail ? tail.split(":") : [];
    while (groups.length + after.length < 8) groups.push("0");
    groups.push(...after);
  }
  const network = groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, ""));
  return `${network.join(":")}::/64`;
}
