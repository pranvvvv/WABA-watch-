import { Contact, Legal } from "@/components/legal";
export const metadata = { title: "Refunds" };
export default function Page() {
  return <Legal title="Refunds" parts={[
    ["Try it first", "The 14-day trial has everything in the Agency plan and needs no card, so you can decide before you pay."],
    ["First payment", "If a plan isn’t right for you, ask within 14 days of your first payment and we refund it in full."],
    ["Renewals", "A yearly renewal can be refunded within 14 days. Monthly renewals aren’t refunded, but you can cancel at any time and keep the plan until the month ends."],
    ["Our mistake", "If you were charged wrongly, we refund it whenever you notice."],
    ["How to ask", <>Write to <Contact /> from the email address you sign in with. Dodo Payments sends the money back to the card or account you paid with.</>],
  ]} />;
}
