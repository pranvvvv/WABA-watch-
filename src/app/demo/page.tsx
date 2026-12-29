import { Button } from "@/components/button";
import { Demo } from "@/components/demo";
import { Lenses } from "@/components/lens";
import { Shell } from "@/components/shell";
export const metadata = { title: "Demo", description: "Click through WABA Watch with sample data." };
export const dynamic = "force-dynamic";
export default function Page() {
  return <><Lenses /><Shell home="/" items={[{ href: "/demo", label: "Clients", icon: "people" }]} note="Demo. Every business and number here is invented. Nothing you press is sent anywhere."
    end={<Button size="sm" variant="ghost" label="Leave demo" href="/" />}><Demo now={new Date().toISOString()} /></Shell></>;
}
