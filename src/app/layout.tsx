import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: { default: "WABA Watch", template: "%s · WABA Watch" },
  description: "Watches your clients' WhatsApp Cloud API numbers and tells you when one is in trouble, with the next step to take.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Providers><a className="skip" href="#main">Skip to content</a>{children}</Providers></body></html>;
}
