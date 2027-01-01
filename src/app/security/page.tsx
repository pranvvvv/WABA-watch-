import { Contact, Legal } from "@/components/legal";
export const metadata = { title: "Security" };
export default function Page() {
  return <Legal title="Security" draft={false} parts={[
    ["It can’t send messages", "The monitor is a separate app in the client’s own Meta business. We test each token and refuse it if it is allowed to send."],
    ["Secrets", "Tokens and app secrets are encrypted in the database and never shown again, not even to you. Every call to Meta is signed with the app secret, and a notice from Meta is only accepted with a valid signature."],
    ["Your data stays apart", "Every record belongs to one agency. The database itself enforces that, on top of the checks in the app."],
    ["Signing in", "There are no passwords to steal. You sign in with a link sent to your email."],
    ["Keys for AI tools", "A key does no more than the person who made it, is read-only unless you say otherwise, and stops when that person leaves the team."],
    ["When we can’t see", "An account we can’t check turns grey and says Unknown. We never show it as healthy."],
    ["Found a problem?", <>Write to <Contact />. Please give us time to fix it before you publish it, and don’t open data that isn’t yours. We won’t take action against anyone who reports in good faith.</>],
  ]} />;
}
