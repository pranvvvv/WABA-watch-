import Link from "next/link";
import { Button } from "@/components/button";
import { Brand } from "@/components/brand";
import { Escalation } from "@/components/escalation";
import { Icon } from "@/components/icon";
import { Lenses } from "@/components/lens";
import { Reveals } from "@/components/reveal";
import { NotePreview, Pile, Stage } from "@/components/stage";
import { Tick } from "@/components/status";
import { Watches } from "@/components/watches";

const READ = ["Account and number health", "Quality rating and messaging limit", "Template names and status", "How many messages were sent and delivered", "Meta’s ban and restriction notices"];
const NEVER = ["Message text or media", "Your clients’ customers’ phone numbers", "Any token that can send a message"];
const STEPS: [string, string][] = [
  ["Your client agrees.", "They get a link to a short agreement and accept it online. Meta requires one before anyone outside the business handles this data."],
  ["You add a monitor app.", "A small app in the client’s own Meta portfolio, next to the live one. Every step is on screen while you do it."],
  ["You paste four values.", "App ID, app secret, token and account ID. The token and secret are encrypted when saved and never shown again."],
];
const CHECKS = ["Token valid", "Health read", "Notice received from Meta", "Test alert delivered"];
const PLANS = [
  { name: "Free", price: "$0", alt: "", numbers: "1 number", yes: ["Telegram and email alerts", "1 seat"], no: ["Backup contact and escalation", "Monthly client reports*", "Alerts to n8n or Make*"] },
  { name: "Solo", price: "$19", alt: "or ₹1,499", numbers: "5 numbers", yes: ["Telegram and email alerts", "1 seat", "Backup contact and escalation", "Monthly client reports*", "Alerts to n8n or Make*"], no: [] },
  { name: "Agency", price: "$49", alt: "or ₹3,999", numbers: "25 numbers", yes: ["Telegram and email alerts", "3 seats", "Backup contact and escalation", "Monthly client reports, with your logo*", "Alerts to n8n or Make*"], no: [] },
];
const FAQ: [string, string][] = [
  ["Will this touch my client’s live bot?", "No. The monitor is a separate app with its own token. The live app, its webhooks and its messages carry on exactly as they are."],
  ["Can it tell me before a ban happens?", "When Meta schedules a ban it sends a notice with a date, and we pass that on as it arrives. If Meta disables an account without warning, you hear about it when it happens."],
  ["What if WABA Watch can’t see the account?", "It turns grey and says Unknown. A number is only green when a recent check proved it is healthy."],
  ["Will it wake me for small things?", "No. Critical problems alert at any hour. Warnings alert once. Minor changes wait for the 9:00 digest in your time zone."],
  ["What happens when I disconnect a client?", "The stored token and secret are erased at once, together with that account’s history. The client’s own messaging is not affected."],
];

export default function Home() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  const pilot = contact && <a className="more" href={`mailto:${contact}?subject=WABA%20Watch%20pilot`}>Ask for a pilot place<Icon name="chevron" size={16} /></a>;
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

      <section className="cols band" id="prices"><h2 className="say" data-reveal=""><b>Planned prices.</b> WABA&nbsp;Watch is in a private pilot, by invitation. These are the plans it will launch with.</h2>
        <div className="plans" data-reveal="">{PLANS.map((p) => <article key={p.name}><h3>{p.name}</h3><p className="plan-n">{p.numbers}</p><p className="price num"><b>{p.price}</b><span>a month{p.alt && ` ${p.alt}`}</span></p>
          <ul>{p.yes.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}{p.no.map((x) => <li key={x} className="off"><Icon name="minus" size={16} /><span><span className="sr">Not included: </span>{x}</span></li>)}</ul></article>)}</div>
        <p className="foot-note">* Comes after the pilot. Extra numbers on Solo and Agency are $2 each a month.</p></section>

      <section className="cols band faq"><h2 className="say"><b>Fair questions.</b></h2><div>{FAQ.map(([q, a]) => <details key={q} name="faq"><summary>{q}<Icon name="plus" size={18} /></summary><p>{a}</p></details>)}</div></section>

      <section className="closing"><h2>Break a client&rsquo;s number.<br />It&rsquo;s only a demo.</h2><div className="cta"><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{pilot}</div></section>
    </main>
    <footer className="site-foot"><div className="cols"><p>WABA Watch is independent and not affiliated with Meta or WhatsApp.</p><nav aria-label="Footer"><Link href="/demo">Demo</Link><Link href="/sign-in">Sign in</Link><Link href="/privacy">Privacy</Link></nav></div></footer>
  </div>;
}
