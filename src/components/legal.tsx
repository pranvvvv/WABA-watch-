import Link from "next/link";
import { SITE } from "@/lib/site";
import { Brand } from "./brand";
export const LegalLinks = () => <><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds</Link><Link href="/security">Security</Link></>;
export const Contact = () => (SITE.contactEmail ? <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a> : <>the address we publish here before launch</>);
/** The plain reading pages: one column, the same order on each. */
export function Legal({ title, updated = "29 December 2026", draft = true, parts }: { title: string; updated?: string; draft?: boolean; parts: [string, React.ReactNode][] }) {
  return <div className="plain-page legal"><header><Brand /></header><main id="main"><h1>{title}</h1><p className="quiet small lede">{draft ? "Draft wording, not yet checked by a lawyer. " : ""}Last changed {updated}.</p>
    <div className="panel stack">{parts.map(([t, b]) => <section key={t}><h2>{t}</h2><p>{b}</p></section>)}</div></main><nav className="legal-links small" aria-label="Legal"><LegalLinks /></nav></div>;
}
