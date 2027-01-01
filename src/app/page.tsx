import Link from "next/link";
import { Button } from "@/components/button";
import { Brand } from "@/components/brand";
import { Escalation } from "@/components/escalation";
import { Icon } from "@/components/icon";
import { LegalLinks } from "@/components/legal";
import { Lenses } from "@/components/lens";
import { Reveals } from "@/components/reveal";
import { NotePreview, Pile, Stage } from "@/components/stage";
import { Mark, Tick } from "@/components/status";
import { Watches } from "@/components/watches";
import { EXTRA_NUMBER_USD, money, PLANS, TRIAL_DAYS, YEAR_MONTHS, type PlanId } from "@/lib/plans";
import { SITE } from "@/lib/site";

const READ = ["Account and number health", "Quality rating and messaging limit", "Template names and status", "How many messages were sent and delivered", "Meta’s ban and restriction notices"];
const NEVER = ["Message text or media", "Your clients’ customers’ phone numbers", "Any token that can send a message"];
const STEPS: [string, string][] = [
  ["Your client agrees.", "They get a link to a short agreement and accept it online. Meta requires one before anyone outside the business handles this data."],
  ["You add a monitor app.", "A small app in the client’s own Meta portfolio, next to the live one. Every step is on screen while you do it."],
  ["You paste four values.", "App ID, app secret, token and account ID. The token and secret are encrypted when saved and never shown again."],
];
const CHECKS = ["Token valid", "Health read", "Notice received from Meta", "Test alert delivered"];
const INCLUDES: Record<PlanId, { yes: string[]; no: string[] }> = {
  free: { yes: ["Telegram and email alerts", "Your AI tools", "1 seat"], no: ["Backup contact and escalation", "Monthly client reports", "Webhooks for n8n and Make"] },
  solo: { yes: ["Telegram and email alerts", "Your AI tools", "1 seat", "Backup contact and escalation", "Monthly client reports", "Webhooks for n8n and Make"], no: [] },
  agency: { yes: ["Telegram and email alerts", "Your AI tools", "3 seats", "Backup contact and escalation", "Monthly client reports, with your logo", "Webhooks for n8n and Make"], no: [] },
};
const FAQ: [string, string][] = [
  ["Will this touch my client’s live bot?", "No. The monitor is a separate app with its own token. The live app, its webhooks and its messages carry on exactly as they are."],
  ["Can it tell me before a ban happens?", "When Meta schedules a ban it sends a notice with a date, and we pass that on as it arrives. If Meta disables an account without warning, you hear about it when it happens."],
  ["What if WABA Watch can’t see the account?", "It turns grey and says Unknown. A number is only green when a recent check proved it is healthy."],
  ["Will it wake me for small things?", "No. Critical problems alert at any hour. Warnings alert once. Minor changes wait for the 9:00 digest in your time zone."],
  ["Do I need a card to try it?", `No. The first ${TRIAL_DAYS} days include everything in the Agency plan. After that you move to the Free plan unless you choose another one.`],
  ["What happens when I disconnect a client?", "The stored token and secret are erased at once, together with that account’s history. The client’s own messaging is not affected."],
];

export default function Home() {
  const contact = SITE.contactEmail, open = SITE.signupsOpen;
  const start = open && <Link className="more" href="/sign-in">Start free<Icon name="chevron" size={16} /></Link>;
  const pilot = start || contact && <a className="more" href={`mailto:${contact}?subject=WABA%20Watch%20pilot`}>Ask for a pilot place<Icon name="chevron" size={16} /></a>;
  return <div className="landing"><Reveals /><Lenses />
    <header className="top glass" data-lens="8"><Brand /><nav aria-label="Sections"><a href="#alerts">Alerts</a><a href="#watches">What it watches</a><a href="#privacy">Privacy</a><a href="#prices">Prices</a></nav><div className="top-end"><Link href="/sign-in">Sign in</Link><Button size="sm" variant="primary" label="Try the demo" href="/demo" /></div></header>
    <main id="main">
      <section className="hero"><h1>Know before your&nbsp;client does.</h1><p className="lead">WABA Watch looks after the WhatsApp Business numbers you run for clients. When one is in trouble, you get one clear alert and the next step.</p>
        <div className="cta"><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{pilot || <a className="more" href="#alerts">See how it works<Icon name="chevron" size={16} /></a>}</div></section>
      <Stage />

      <section className="cols band" id="alerts"><h2 className="say" data-reveal=""><b>Made to be read half asleep.</b> Each alert says what broke, what still works and what to do now.</h2>
        <div className="feature dawn" data-reveal=""><div className="feature-say"><h3>One alert, not five.</h3><p>When one problem causes the others, they join it. You get the cause, not a pile.</p></div><Pile /></div>
        <div className="feature plainly" data-reveal=""><div className="feature-say"><h3>The hard message is already written.</h3><p>A note for your client in plain words, without blame. Change what you like and send it yourself.</p></div><NotePreview /></div>
      </section>

      <Escalation />

      <section className="cols band" id="watches"><h2 className="say" data-reveal=""><b>Three kinds of trouble.</b> Meta&rsquo;s notices are passed on as they arrive. Everything else is checked every 10 minutes, and seen twice before anyone is woken.</h2><Watches /></section>

      <section className="cols band" id="privacy"><div className="listen"><div className="listen-say" data-reveal=""><h2 className="say"><b>It listens. It can&rsquo;t speak.</b> We refuse any access token that could send a message.</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bubble.webp" width="900" height="692" alt="" loading="lazy" /></div>
        <div className="listen-lists" data-reveal=""><h3 className="group-title">What we read</h3><ul className="inset lines">{READ.map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}</ul><h3 className="group-title">What we never store</h3><ul className="inset lines no">{NEVER.map((x) => <li key={x}><Icon name="cross" size={18} />{x}</li>)}</ul></div></div></section>

      <section className="cols band"><h2 className="say" data-reveal=""><b>Connected in about 15 minutes.</b> Once for each client. Their live bot isn&rsquo;t touched.</h2>
        <div className="setup" data-reveal=""><ol>{STEPS.map(([t, d]) => <li key={t}><p><b>{t}</b> {d}</p></li>)}</ol>
          <div className="setup-end"><p className="group-title">It only says connected when</p><ul className="inset lines">{CHECKS.map((c) => <li key={c}><Tick state="passed" />{c}</li>)}</ul></div></div></section>

      <section className="cols band" id="tools"><h2 className="say" data-reveal=""><b>Fits the tools you already use.</b> Ask Claude, Cursor or VS&nbsp;Code which clients need you, or send every alert to n8n or Make.</h2>
        <div className="feature plainly" data-reveal=""><div className="feature-say"><h3>Sign in, and it’s connected.</h3><p>Steps for Claude, ChatGPT, Cursor, VS Code and more are in the app, with the commands to copy. Your AI tool never sees a Meta token.</p></div>
          <div className="ask-card"><p className="ask-q">Which of my clients need me right now?</p><div className="ask-a"><p><Mark status="critical" /><span><b>Bloom Dental.</b> Meta will disable the account in 6 days. Start the appeal today.</span></p><p><Mark status="unknown" /><span><b>Nila Interiors.</b> We can&rsquo;t see it. The token needs replacing.</span></p><p><Mark status="healthy" /><span>The other three are healthy.</span></p></div></div></div></section>

      <section className="cols band" id="prices"><h2 className="say" data-reveal="">{open ? <><b>Try everything for {TRIAL_DAYS} days.</b> No card needed. Then stay on Free or pick a plan.</> : <><b>Planned prices.</b> WABA&nbsp;Watch is in a private pilot, by invitation. These are the plans it will launch with.</>}</h2>
        <div className="plans" data-reveal="">{Object.values(PLANS).map((p) => <article key={p.id}><h3>{p.name}</h3><p className="plan-n">{p.numbers} number{p.numbers === 1 ? "" : "s"}</p><p className="price num"><b>{money(p.usd, "USD")}</b><span>a month{p.usd > 0 && ` or ${money(p.inr, "INR")} in India`}</span></p>
          <ul>{INCLUDES[p.id].yes.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}{INCLUDES[p.id].no.map((x) => <li key={x} className="off"><Icon name="minus" size={16} /><span><span className="sr">Not included: </span>{x}</span></li>)}</ul></article>)}</div>
        <p className="foot-note">Pay yearly and get {12 - YEAR_MONTHS} months free. Extra numbers on Solo and Agency are {money(EXTRA_NUMBER_USD, "USD")} each a month. Tax may be added at checkout.</p></section>

      <section className="cols band faq"><h2 className="say"><b>Fair questions.</b></h2><div>{FAQ.map(([q, a]) => <details key={q} name="faq"><summary>{q}<Icon name="plus" size={18} /></summary><p>{a}</p></details>)}</div></section>

      <section className="closing"><h2>Break a client&rsquo;s number.<br />It&rsquo;s only a demo.</h2><div className="cta"><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{pilot}</div></section>
    </main>
    <footer className="site-foot"><div className="cols"><p>WABA Watch is independent and not affiliated with Meta or WhatsApp.</p><nav aria-label="Footer"><Link href="/demo">Demo</Link><Link href="/sign-in">Sign in</Link><LegalLinks /></nav></div></footer>
  </div>;
}
