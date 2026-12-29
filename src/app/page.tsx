import { Fragment } from "react";
import Link from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Brand } from "@/components/brand";
import { Figure } from "@/components/dish";
import { HeroField } from "@/components/hero-field";
import { Icon, type IconName } from "@/components/icon";
import { Reveals } from "@/components/reveal";
import { CheckStrip, Dashboard, Delivery, Digest, Merge, Note, Phone, Portfolio, Templates } from "@/components/scenes";
import { Mark, StatusTag, Tick } from "@/components/status";
import { Story } from "@/components/story";

const HEADLINE = "Know a client’s WhatsApp number is in trouble before they do.".split(" ");
const CRITICAL: [IconName, string, string][] = [
  ["clock", "Account scheduled to be disabled", "With the date, while there is still time to ask Meta for a review."],
  ["off", "Account disabled, deleted or offboarded", "Every number on the account has stopped."],
  ["mute", "Starting chats or replying blocked", "Which of the two is blocked, and until when."],
  ["ban", "Number can’t send", "With Meta’s own error and its suggested fix."],
];
const WARNING: [IconName, string][] = [["template", "Template paused, disabled or rejected"], ["tag", "Template about to change category"], ["gauge", "Messaging limit fell"], ["drop", "Fewer messages delivered than normal"], ["pause", "Traffic stopped when it shouldn’t have"]];
const UNKNOWN: [IconName, string][] = [["key", "Monitoring token expired or revoked"], ["plug", "Monitor app removed"], ["clock", "No answer from Meta for 30 minutes"]];
const READ = ["Account and number health", "Quality rating and messaging limit", "Template names and status", "How many messages were sent and delivered", "Meta’s ban and restriction notices"];
const NEVER = ["Message text or media", "Your clients’ customers’ phone numbers", "Any token that can send a message"];
const STEPS: [IconName, string, string][] = [
  ["sign", "Your client agrees", "They get a link to a short agreement and accept it online. Meta requires one before anyone outside the business handles this data."],
  ["app", "Add a monitor app", "You create a small app in the client’s own Meta portfolio, next to the live one. Every step is on screen while you do it."],
  ["key", "Paste four values", "App ID, app secret, token and account ID. The token and secret are encrypted when saved and never shown again."],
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
  const pilot = contact && <Button size="lg" label="Ask for a pilot place" href={`mailto:${contact}?subject=WABA%20Watch%20pilot`} />;
  return <div className="landing"><Reveals />
    <header className="on-field site-bar"><div className="bar-in"><Brand /><nav className="site-nav" aria-label="Sections"><a className="plain" href="#watches">What it watches</a><a className="plain" href="#alerts">Alerts</a><a className="plain" href="#safety">Safety</a><a className="plain" href="#prices">Prices</a></nav><div className="bar-end"><Button label="Sign in" variant="ghost" href="/sign-in" /></div></div></header>
    <main id="main">
      <section className="hero on-field"><HeroField /><div className="hero-in cols grid">
        <h1>{HEADLINE.map((w, i) => <Fragment key={i}><span className="rise" style={{ ["--i" as string]: i }}>{w}</span> </Fragment>)}</h1>
        <div className="hero-say rise" style={{ ["--i" as string]: 9 }}>
          <p className="lead">For freelancers and small agencies running WhatsApp Cloud API numbers for clients. One clear alert, with the next step to take.</p>
          <div className="row-btns" style={{ marginTop: 28 }}><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{pilot}</div></div>
        <div className="hero-window rise" style={{ ["--i" as string]: 14 }}><Dashboard /></div>
        <Phone />
      </div></section>

      <section className="band" id="watches"><div className="cols"><div className="grid intro" data-reveal=""><h2 className="c6">What it watches</h2><p className="lead c6">Notices from Meta are passed on as they arrive. Everything else is checked every 10 minutes, and seen twice before anyone is woken.</p></div>
        <div className="grid tiles" data-reveal="">
          <div className="tile rose c7"><h3 className="status s-critical"><Mark status="critical" /><span>Critical</span></h3><p className="tile-say">Alerts at any hour and repeats until someone answers.</p>
            <ul className="rows">{CRITICAL.map(([i, t, d]) => <li key={t}><span className="chip-ico"><Icon name={i} /></span><div><b>{t}</b><p>{d}</p></div></li>)}</ul></div>
          <div className="tile butter c5"><h3 className="status s-warning"><Mark status="warning" /><span>Warning</span></h3><p className="tile-say">Alerts once, with the next step.</p>
            <Delivery /><ul className="lines">{WARNING.map(([i, t]) => <li key={t}><Icon name={i} />{t}</li>)}</ul></div>
          <div className="tile slate wide-tile"><div><h3 className="status s-unknown"><Mark status="unknown" /><span>Unknown</span></h3><p className="tile-say">Turns grey when we can&rsquo;t see. Never green by default.</p>
            <ul className="lines">{UNKNOWN.map(([i, t]) => <li key={t}><Icon name={i} />{t}</li>)}</ul></div><CheckStrip /></div>
        </div></div></section>

      <section className="night"><div className="cols"><Story /></div></section>

      <section className="band" id="alerts"><div className="cols"><div className="grid intro" data-reveal=""><h2 className="c6">Less noise, and the next step ready</h2><p className="lead c6">An alert is only useful if you can act on it half asleep. Each one says what broke, what still works and what to do now.</p></div>
        <div className="grid tiles" data-reveal="">
          <div className="tile lilac c7"><h3>Five problems, one alert</h3><p>When one problem causes the others, they join it. You get the cause, not a pile of notifications.</p><Merge /></div>
          <div className="tile peach c5"><h3>The client note is already written</h3><p>Plain words, no blame. Edit it, copy it and send it yourself.</p><Note /></div>
          <div className="tile mint c6"><h3>Templates, by name</h3><p>Mark the ones a client depends on. If one of those stops, the alert is critical instead of a warning.</p><Templates /></div>
          <div className="tile sun c6"><h3>Small things wait for 9:00</h3><p>One digest in the morning, in your time zone. Quiet days send nothing.</p><Digest /></div>
        </div></div></section>

      <section className="band sky-band" id="safety"><div className="cols grid safety"><div className="c5" data-reveal=""><h2>It listens. It can&rsquo;t speak.</h2><p className="lead">Each client keeps a small monitor app in their own Meta portfolio. We refuse any access token that could send a message.</p>
          <div className="two"><div><h3>What we read</h3><ul className="ticks">{READ.map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}</ul></div><div><h3>What we never store</h3><ul className="ticks no">{NEVER.map((x) => <li key={x}><Icon name="cross" size={18} />{x}</li>)}</ul></div></div></div>
        <div className="c6 from7 safety-fig"><Portfolio /><div className="listen"><Figure /><p><b>WABA Watch</b><br />One way only: it receives.</p></div></div></div></section>

      <section className="band"><div className="cols"><div className="grid intro" data-reveal=""><h2 className="c6">Connected in about 15 minutes</h2><p className="lead c6">You do this once for each client. You only see &ldquo;connected&rdquo; after a real notice from Meta and a real alert on your phone.</p></div>
        <ol className="connect" data-reveal="">{STEPS.map(([i, t, d], n) => <li key={t}><span className={`step-ico k${n}`}><Icon name={i} size={26} /></span><h3>{t}</h3><p>{d}</p></li>)}
          <li className="last"><h3>Four checks turn green</h3><ul>{CHECKS.map((c) => <li key={c}><Tick state="passed" />{c}</li>)}</ul></li></ol></div></section>

      <section className="band price-band" id="prices"><div className="cols"><div className="grid intro" data-reveal=""><h2 className="c6">Planned prices</h2><p className="lead c6">WABA Watch is in a private pilot, by invitation. These are the plans it will launch with.</p></div>
        <div className="plans" data-reveal="">{PLANS.map((p) => <article key={p.name} className={p.name === "Solo" ? "plan on-field" : "plan"}><h3>{p.name}</h3><p className="price num"><b>{p.price}</b><span>a month{p.alt && <><br />{p.alt}</>}</span></p><p className="plan-n">{p.numbers}</p>
          <ul>{p.yes.map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}{p.no.map((x) => <li key={x} className="off"><Icon name="cross" size={18} /><span><span className="sr">Not included: </span>{x}</span></li>)}</ul></article>)}</div>
        <p className="quiet small" style={{ marginTop: 16 }}>* Comes after the pilot. Extra numbers on Solo and Agency are $2 each a month.</p></div></section>

      <section className="band faq-band"><div className="cols grid"><h2 className="c4">Fair questions</h2><div className="c7 from6 faq" data-reveal="">{FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div></div></section>

      <section className="closing on-field"><div className="cols"><div className="closing-in"><h2>Break a client&rsquo;s number. It&rsquo;s only a demo.</h2><p className="lead">Open the alert, acknowledge it, draft the note, then pretend Meta fixed it.</p><div className="row-btns"><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{pilot}</div></div>
        <svg className="closing-line" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70H210l18-44 26 84 18-40H470l18-44 26 84 18-40H730l18-44 26 84 18-40H900" className="a" /><path d="M900 70H1200" className="b" /></svg></div></section>
    </main>
    <footer className="site-foot"><div className="cols"><div><Brand /><p>Watches WhatsApp Cloud API numbers for the people who look after them.</p></div><nav aria-label="Footer"><Link className="plain" href="/demo">Demo</Link><a className="plain" href="#watches">What it watches</a><a className="plain" href="#safety">Safety</a><a className="plain" href="#prices">Prices</a><Link className="plain" href="/sign-in">Sign in</Link><Link className="plain" href="/privacy">Privacy</Link></nav><p className="legal">WABA Watch is independent and not affiliated with Meta or WhatsApp.</p></div></footer>
  </div>;
}
