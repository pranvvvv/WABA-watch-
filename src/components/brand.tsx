import Link from "next/link";
/** A heartbeat in a message bubble, the same object as the glass one on the front page. */
export const Logo = ({ size = 26 }: { size?: number }) => <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d="M11 4h10a9 9 0 0 1 9 9v1a9 9 0 0 1-9 9H11.5L4.6 27.6c-.8.5-1.8-.2-1.5-1.2L4.5 21A9 9 0 0 1 2 14v-1a9 9 0 0 1 9-9z" fill="var(--accent)" /><path d="M7.5 13.7h3.7l2.3-5 3.8 9.5 2-4.5h1.9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><circle cx="24.7" cy="13.7" r="1.9" fill="#ff8a75" /></svg>;
export const Brand = ({ href = "/" }: { href?: string }) => <Link className="brand" href={href}><Logo /><span>WABA Watch</span></Link>;
