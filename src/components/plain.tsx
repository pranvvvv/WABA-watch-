import Link from "next/link";
export function Plain({ title, children }: { title: string; children: React.ReactNode }) {
  return <><header className="bar"><div className="bar-in"><Link className="brand" href="/">WABA Watch</Link></div></header><main id="main" className="wrap" style={{ maxWidth: 680 }}><h1 style={{ fontSize: 30, marginBottom: 20 }}>{title}</h1>{children}</main></>;
}
