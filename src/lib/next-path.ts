/** Where to go after signing in. Only pages of our own app. */
export const safeNext = (v: unknown): string => (typeof v === "string" && (/^\/oauth\/authorize\?[\w=&%.~:+*-]{1,3500}$/.test(v) || /^\/(clients|incidents|reports|settings|setup|connect)(\/[\w-]+)*(\?[\w=&-]*)?$/.test(v)) ? v : "/clients");
