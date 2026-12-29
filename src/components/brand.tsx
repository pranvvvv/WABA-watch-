import Link from "next/link";
/** A heartbeat that ends in a red dot: the line this product watches. */
export const Logo = ({ size = 28 }: { size?: number }) => <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" className="logo-bg" /><path d="M4 18h5.5l3-8.5 5 14 2.8-5.5H22" fill="none" className="logo-line" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="26" cy="18" r="2.6" fill="#ff8d78" /></svg>;
export const Brand = ({ href = "/" }: { href?: string }) => <Link className="brand" href={href}><Logo /><span>WABA Watch</span></Link>;

/** Two letters on one of six tints, the same tint every time for the same name. */
export function Avatar({ name, size = "" }: { name: string; size?: "" | "sm" }) {
  const w = name.trim().split(/\s+/), hue = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;
  return <span className={`avatar h${hue} ${size}`} aria-hidden="true">{((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : w[0]?.[1] ?? "")).toUpperCase()}</span>;
}
