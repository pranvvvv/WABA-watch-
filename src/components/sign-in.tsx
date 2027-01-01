"use client";
import { useActionState, useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { TextInput } from "@astryxdesign/core/TextInput";
import { codeAction, googleAction, signInAction } from "@/app/actions";
import { Button } from "./button";

/** Email link first. Google and the six-digit code appear only when the site has them switched on. */
export function SignIn({ local, linkError, google, next, open }: { local: boolean; linkError: boolean; google: boolean; next: string; open: boolean }) {
  const [s, go, busy] = useActionState(signInAction, null), [c, check, checking] = useActionState(codeAction, null);
  const [email, setEmail] = useState(""), [code, setCode] = useState(""), [again, setAgain] = useState(false), [wait, setWait] = useState(0);
  useEffect(() => { if (s?.sent) { setAgain(false); setWait(60); } }, [s]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  if (local) return <><h1>Look around first</h1><p className="auth-lead">You are running WABA Watch on your own computer. The sample agency has five clients, some of them in trouble.</p>
    <form action={go} className="form"><input type="hidden" name="next" value={next} /><Button type="submit" size="lg" variant="primary" label="Open the sample agency" isLoading={busy} />{s?.error && <Banner status="error" title={s.error} />}<p className="quiet small">The first time takes a few seconds, while it plays through 12 days of history.</p></form></>;
  if (s?.sent && !again) return <><h1>Check your email</h1><p className="auth-lead">We sent a sign-in link to <strong>{email}</strong>.</p>
    <ol className="guide"><li>Open the email from WABA Watch. It can take a minute to arrive.</li><li>Press the link <strong>in this browser</strong>, on this device. It works once, for one hour.</li><li>Nothing there? Look in spam, then send it again.</li></ol>
    {s.code && <form action={check} className="form auth-code"><input type="hidden" name="email" value={email} /><TextInput label="Or type the 6-digit code from the email" htmlName="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={setCode} />{c?.error && <Banner status="error" title={c.error} />}<div><Button type="submit" label="Sign in with the code" isLoading={checking} isDisabled={code.trim().length < 6} /></div></form>}
    <div className="row-btns"><Button label="Open Gmail" href="https://mail.google.com" target="_blank" rel="noreferrer" /><Button label="Open Outlook" href="https://outlook.live.com/mail" target="_blank" rel="noreferrer" /></div>
    <form action={go} className="row-btns"><input type="hidden" name="email" value={email} /><input type="hidden" name="next" value={next} /><Button type="submit" variant="ghost" label={wait > 0 ? `Send again in ${wait}s` : "Send it again"} isDisabled={wait > 0} isLoading={busy} /><Button variant="ghost" label="Use another address" onClick={() => setAgain(true)} /></form></>;
  return <><h1>Sign in</h1><p className="auth-lead">Enter your work email and we&rsquo;ll send you a link. There is no password to remember.</p>
    {linkError && !s && <Banner status="error" title="That link didn’t work" description="It may have expired, been used already, or been opened in another browser. Ask for a new one here." />}
    {google && <form action={googleAction} className="form"><Button type="submit" size="lg" label="Continue with Google" /></form>}
    <form action={go} className="form"><input type="hidden" name="next" value={next} /><TextInput label="Work email" type="email" htmlName="email" value={email} onChange={setEmail} autoComplete="email" isRequired />{s?.error && <Banner status="error" title={s.error} />}<Button type="submit" size="lg" variant="primary" label="Email me a sign-in link" isLoading={busy} /></form>
    <p className="quiet small">{open ? "New here? The same link creates your account and starts a 14-day free trial. No card needed." : "New agencies join by invitation for now. If someone invited you to their team, use the address they invited."}</p></>;
}
