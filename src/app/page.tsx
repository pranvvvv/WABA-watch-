import { Fragment } from "react";
import Link from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Figure } from "@/components/dish";
import { Reveals } from "@/components/reveal";
import { Story } from "@/components/story";
import { HeroField } from "@/components/hero-field";
import { Mark, StatusTag } from "@/components/status";
import { RULES } from "@/lib/rules";

const HEADLINE = "Know a client’s WhatsApp number is in trouble before they do.".split(" ");
const WATCH = [
  { status: "critical" as const, title: "Critical", span: "c6 first", note: "Alerts at any hour and repeats until someone answers.", items: ["Account scheduled to be disabled", "Account disabled, deleted or offboarded", "Starting chats or replying blocked", "Number can't send"] },
  { status: "warning" as const, title: "Warning", span: "c3", note: "Alerts once, with the next step.", items: ["Template paused, disabled or rejected", "Template about to change category", "Messaging limit fell", "Fewer messages delivered than normal", "Traffic stopped when it shouldn't have"] },
  { status: "unknown" as const, title: "Unknown", span: "c3", note: "Turns grey within 15 minutes, never green.", items: ["Monitoring token expired or revoked", "Monitor app removed", "No answer from Meta for 30 minutes"] },
];
const PLANS: [string, string, string, string][] = [
  ["Price a month", "$0", "$19 or ₹1,499", "$49 or ₹3,999"], ["Numbers", "1", "5", "25"], ["Telegram and email alerts", "Yes", "Yes", "Yes"],
  ["Backup contact and escalation", "No", "Yes", "Yes"], ["Monthly client reports*", "No", "Yes", "Yes, with your logo"], ["Alerts to n8n or Make*", "No", "Yes", "Yes"], ["Seats", "1", "1", "3"],
];

export default function Home() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  const c = RULES[1].copy({ data: {}, deadline: new Date(Date.UTC(2027, 0, 4)), tz: "UTC" });
  return <><Reveals />
    <header className="bar"><div className="bar-in"><Link className="brand" href="/">WABA Watch</Link><div className="bar-end"><Button label="Sign in" variant="ghost" href="/sign-in" /></div></div></header>
    <main id="main">
      <section className="hero"><HeroField /><div className="hero-in cols grid">
        <h1>{HEADLINE.map((w, i) => <Fragment key={i}><span className="rise" style={{ ["--i" as string]: i }}>{w}</span> </Fragment>)}</h1>
        <div className="hero-say c5 rise" style={{ ["--i" as string]: 9 }}>
          <p className="lead">For freelancers and small agencies running WhatsApp Cloud API numbers for clients. One clear alert, with the next step to take.</p>
          <div className="row-btns" style={{ marginTop: 28 }}><Button size="lg" variant="primary" label="Try the demo" href="/demo" />{contact && <Button size="lg" label="Ask for a pilot place" href={`mailto:${contact}?subject=WABA%20Watch%20pilot`} />}</div></div>
        <figure className="hero-card alert c5 from8 rise" style={{ ["--i" as string]: 20 }} aria-label="Example alert"><StatusTag status="critical" /><p className="problem">{c.summary}</p><p className="who">Bloom Dental, <span className="num">+44 20 7946 0123</span></p><p>{c.effect}</p><p><strong>Do this now:</strong> {c.next}</p>
          <div className="fake-btns" aria-hidden="true"><span>Acknowledge</span><span>Open in Meta</span><span>Draft client note</span></div></figure>
      </div></section>
      <section className="band"><div className="cols"><div className="grid" data-reveal=""><h2 className="c6">What it watches</h2><p className="lead c6" style={{ marginTop: 0 }}>Notices from Meta are passed on as they arrive. Everything else is checked every 10 minutes, and seen twice before anyone is woken.</p></div>
        <div className="watch grid">{WATCH.map((g) => <div key={g.title} className={g.span}><h3 className={`status s-${g.status}`}><Mark status={g.status} /><span>{g.title}</span></h3><p className="quiet small" style={{ marginTop: 4 }}>{g.note}</p><ul data-reveal="">{g.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div></div></section>
      <section className="band"><div className="cols"><Story /></div></section>
      <section className="band"><div className="cols grid" style={{ alignItems: "center" }}><div className="c5" data-reveal=""><h2>It listens. It can&rsquo;t speak.</h2><p className="lead">Each client keeps a small monitor app in their own Meta portfolio, next to the live one. Their bot and messages carry on untouched.</p>
        <p className="lead">We refuse any access token that could send a message, and we never read or store message text or customers&rsquo; phone numbers.</p></div><div className="c5 from8"><Figure /></div></div></section>
      <section className="band"><div className="cols"><div className="grid" data-reveal=""><h2 className="c6">Planned prices</h2><p className="lead c6" style={{ marginTop: 0 }}>WABA Watch is in a private pilot, by invitation. These are the plans it will launch with.</p></div>
        <div className="scroll prices" style={{ marginTop: 48 }}><table style={{ minWidth: 560 }}><colgroup><col style={{ width: "33.33%" }} /><col style={{ width: "16.67%" }} /><col style={{ width: "25%" }} /><col style={{ width: "25%" }} /></colgroup><thead><tr><th><span style={{ position: "absolute", left: -9999 }}>Feature</span></th><th>Free</th><th>Solo</th><th>Agency</th></tr></thead><tbody data-reveal="">{PLANS.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i} className="num">{x}</td>)}</tr>)}</tbody></table></div>
        <p className="quiet small" style={{ marginTop: 12 }}>* Comes after the pilot. Extra numbers on Solo and Agency are $2 each a month.</p></div></section>
    </main>
    <footer><div className="bar-in foot"><span>WABA Watch is independent and not affiliated with Meta or WhatsApp.</span><Link href="/privacy">Privacy</Link></div></footer>
  </>;
}
