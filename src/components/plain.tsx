import { Brand } from "./brand";
export function Plain({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="plain-page"><header><Brand /></header><main id="main"><h1>{title}</h1><div className="panel">{children}</div></main></div>;
}
