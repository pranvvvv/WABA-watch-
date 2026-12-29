/** DRAFT. The PRD requires a lawyer to check this before the first paid connection. */
export const AGREEMENT_VERSION = "draft-2026-12";
export const agreement = (agency: string, client: string): [string, string][] => [
  ["What this covers", `${client} asks ${agency}, using the monitoring service WABA Watch, to watch the health of its WhatsApp Business account. ${client} stays the owner of the account and of the small monitor app created in its Meta business portfolio.`],
  ["What is read", "Account and phone number IDs, health, quality rating, messaging limits, template names and status, and counts of messages sent and delivered."],
  ["What is never read or stored", "Message text, media, or your customers' phone numbers. The access used cannot send messages."],
  ["How the data is used", `Only to monitor ${client}'s own account and to alert ${agency}. It is not shared, sold, or combined with other businesses' data.`],
  ["Ending it", `${client} can stop this at any time by asking ${agency} or by removing the monitor app in Meta. Stored access keys are erased at once and all other data within 24 hours.`],
  ["If something goes wrong", `${client} is told without delay about any security incident that affects its data.`],
];
