/** Where to go after signing in. Only pages of our own app. */
export const safeNext = (v: unknown): string => (typeof v === "string" && /^\/(clients|incidents|reports|settings|setup|connect)(\/[\w-]+)*(\?[\w=&-]*)?$/.test(v) ? v : "/clients");
