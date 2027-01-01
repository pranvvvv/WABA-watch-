import { Contact, Legal } from "@/components/legal";
import { GRACE_DAYS, TRIAL_DAYS } from "@/lib/plans";
import { SITE } from "@/lib/site";
export const metadata = { title: "Terms" };
export default function Page() {
  return <Legal title="Terms" parts={[
    ["Who this is between", `${SITE.company || "The operator of WABA Watch"}, and the agency or freelancer that opens an account. WABA Watch is independent and not affiliated with Meta or WhatsApp.`],
    ["What you get", "We check the WhatsApp Business accounts you connect, tell you about problems we can see, and suggest a next step. We can’t see everything Meta decides, and Meta can act without warning. WABA Watch can’t prevent or undo a ban."],
    ["What you need", "Your client’s permission before you connect their account. Our agreement page collects it. You keep your sign-in, your keys and your contact details safe and up to date."],
    ["Fair use", "Don’t use WABA Watch to break Meta’s rules, to connect accounts you have no right to see, or to overload the service. We may pause an account that does."],
    ["Trial and payment", `Every agency gets a ${TRIAL_DAYS}-day free trial without a card. Paid plans renew by themselves until you cancel. Dodo Payments sells the plan, takes the payment and sends the invoice.`],
    ["If a payment fails", `Everything keeps working for ${GRACE_DAYS} days while we remind you. After that you move to the Free plan. Numbers above its limit are paused, not deleted.`],
    ["Cancelling", "Cancel under Settings, Billing. Your plan runs to the end of the period you paid for."],
    ["Availability", "We work to keep checks running every minute, and we show Unknown when we can’t see an account. We don’t promise that the service never stops, and you shouldn’t rely on it alone for anything where a missed alert could cause serious harm."],
    ["Liability", "To the extent the law allows, our liability is limited to what you paid in the 12 months before the problem."],
    ["Changes and contact", <>We email you at least 30 days before a change that matters. Questions go to <Contact />.</>],
  ]} />;
}
