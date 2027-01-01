import { SettingsNav } from "@/components/settings-nav";
import { requireMember } from "@/lib/server/session";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  return <><div className="head"><h1>Settings</h1></div><SettingsNav owner={m.role === "owner"} viewer={m.role === "viewer"} />{children}</>;
}
