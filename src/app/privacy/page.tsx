import { Plain } from "@/components/plain";
export const metadata = { title: "Privacy" };
export default function Page() {
  return <Plain title="Privacy"><div className="stack"><p className="quiet">Draft wording, not yet checked by a lawyer.</p>
    <p><strong>What we store.</strong> Account and number IDs, display numbers, health, quality, limits, template names and status, message counts, incidents, and the names, emails and Telegram IDs of agency staff and client contacts.</p>
    <p><strong>What we never store.</strong> Message text, media, or the phone numbers of the client&rsquo;s customers.</p>
    <p><strong>How we use it.</strong> Only to monitor the account it came from and to alert that client&rsquo;s agency. No benchmarks and no sharing between clients.</p>
    <p><strong>Access keys.</strong> Tokens and app secrets are encrypted. Tokens that can send messages are refused.</p>
    <p><strong>Deletion.</strong> Disconnecting an account erases its keys at once and its other data within 24 hours. Backups follow 7 days later. To ask for deletion, contact the agency that connected the account.</p></div></Plain>;
}
