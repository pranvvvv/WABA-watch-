export interface Problem { message: string; fix: string }
/** Calls our own API and always comes back with data or a problem a person can act on. */
export async function api<T = any>(path: string, method: string, body?: unknown): Promise<{ data?: T; problem?: Problem }> {
  try {
    const r = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (r.ok) return { data: j };
    return { problem: j?.error ?? { message: "Something went wrong.", fix: "Try again in a moment." } };
  } catch { return { problem: { message: "We couldn't reach WABA Watch.", fix: "Check your internet connection and try again." } }; }
}
