import Link from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Demo } from "@/components/demo";
export const metadata = { title: "Demo", description: "Click through WABA Watch with sample data." };
export const dynamic = "force-dynamic";
export default function Page() {
  return <><div className="strip"><p className="bar-in" style={{ minHeight: 0 }}><span><strong>Demo.</strong> Every business and number here is invented. Nothing you press is sent anywhere.</span></p></div>
    <header className="bar"><div className="bar-in"><Link className="brand" href="/">WABA Watch</Link><div className="bar-end"><Button label="Leave demo" variant="ghost" href="/" /></div></div></header>
    <main id="main" className="wrap"><Demo now={new Date().toISOString()} /></main></>;
}
