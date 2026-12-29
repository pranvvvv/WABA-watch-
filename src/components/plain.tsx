import { Brand } from "./brand";
export function Plain({ title, children }: { title: string; children: React.ReactNode }) {
  return <><header className="bar"><div className="bar-in"><Brand /></div></header><main id="main" className="wrap" style={{ maxWidth: 680 }}><h1 className="plain-title">{title}</h1><div className="panel panel-in">{children}</div></main></>;
}
