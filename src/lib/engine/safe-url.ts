import { resolve4, resolve6 } from "node:dns/promises";

/** True for addresses on the open internet. Everything else could be somebody's private network. */
export function isPublicIp(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i);
  if (v4) {
    const [a, b, c] = v4.slice(1).map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
  }
  // Only global unicast, without the documentation, 6to4 and Teredo ranges.
  return /^[23]/.test(ip) && !/^(2001:0?db8|2002|2001:0{0,4}:)/i.test(ip);
}

/** Refuses webhook addresses that don't lead to a public https server. */
export async function publicHost(raw: string, lookup = async (h: string) => (await Promise.allSettled([resolve4(h), resolve6(h)])).flatMap((r) => (r.status === "fulfilled" ? r.value : []))): Promise<URL> {
  const bad = (why: string) => Object.assign(new Error(why), { permanent: true });
  let u: URL;
  try { u = new URL(raw); } catch { throw bad("That isn't a web address"); }
  if (u.protocol !== "https:") throw bad("The address must start with https://");
  if (u.username || u.password) throw bad("The address must not contain a password");
  if (u.port && u.port !== "443") throw bad("The address must use the normal https port");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^[\d.]+$|:/.test(host)) throw bad("Use a domain name, not an IP address");
  if (!host.includes(".") || /\.(local|internal|localhost|lan|home|corp|test|example)$/i.test(host)) throw bad("That address isn't on the public internet");
  const ips = await lookup(host);
  if (!ips.length) throw new Error("That domain name could not be found");
  if (!ips.every(isPublicIp)) throw bad("That address isn't on the public internet");
  return u;
}
