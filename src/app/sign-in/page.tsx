import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { Button } from "@/components/button";
import { LegalLinks } from "@/components/legal";
import { SignIn } from "@/components/sign-in";
import { Mark } from "@/components/status";
import { isLocal, mode } from "@/lib/config";
import { safeNext } from "@/lib/next-path";
import { currentMember, signupsOpen } from "@/lib/server/session";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const q = await searchParams, off = mode() === "unconfigured";
  if (!off && (await currentMember())) redirect(safeNext(q.next));
  return <div className="auth"><div className="auth-main"><header><Brand /></header>
    <main id="main" className="auth-form">{off ? <><h1>Opening soon</h1><p className="auth-lead">Accounts aren&rsquo;t open yet. Until then you can try everything in the demo, with sample clients and no sign-up.</p><div className="form"><Button size="lg" variant="primary" label="Try the demo" href="/demo" /></div></>
      : <SignIn local={isLocal()} linkError={!!q.error} google={process.env.GOOGLE_SIGN_IN === "1"} next={safeNext(q.next)} open={signupsOpen()} />}</main>
    <footer className="legal-links small"><LegalLinks /></footer></div>
    <aside className="auth-side" aria-hidden="true"><div className="glass auth-alert"><p className="row-btns"><Mark status="critical" /><b>Bloom Dental</b></p><p>Meta will disable this account in 6 days.</p><p className="quiet">Messages still work. Start the appeal today.</p></div>
      <div className="glass auth-alert"><p className="row-btns"><Mark status="healthy" /><b>Oak Street Bakery</b></p><p>Healthy again. It took 18 minutes.</p></div></aside></div>;
}
