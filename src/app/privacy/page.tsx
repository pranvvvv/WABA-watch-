import { Contact, Legal } from "@/components/legal";
export const metadata = { title: "Privacy" };
export default function Page() {
  return <Legal title="Privacy" parts={[
    ["What we store", "Account and number IDs, display numbers, health, quality, limits, template names and status, message counts, incidents, and the names, emails and Telegram chat IDs of agency staff and client contacts."],
    ["What we never store", "Message text, media, or the phone numbers of a client’s customers. We also never store card details: Dodo Payments handles those."],
    ["How we use it", "Only to watch the account it came from, to alert that client’s agency and to write the reports the agency asks for. No benchmarks, no advertising and no sharing between clients."],
    ["Who helps us run it", "Supabase stores the database in London. Cloudflare runs the site. Telegram and Resend carry the alerts. Dodo Payments sells the plans. Each one gets only what its part needs. If an agency adds a webhook or connects an AI tool, alerts and client status go to the service it chose."],
    ["Access keys", "Tokens and app secrets are encrypted. Tokens that can send messages are refused. Keys for AI tools are stored only as a fingerprint."],
    ["Cookies", "Only the ones that keep you signed in. There are no trackers."],
    ["Deletion", "Disconnecting an account erases its keys and history from our database at once. Closing an agency’s account erases everything in it. Backups follow within 7 days. To ask for deletion, contact the agency that connected the account, or write to us."],
    ["Contact", <>Write to <Contact />.</>],
  ]} />;
}
