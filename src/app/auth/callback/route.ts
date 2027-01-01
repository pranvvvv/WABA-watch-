import { cookies } from "next/headers";
import { safeNext } from "@/lib/next-path";
import { redirect } from "next/navigation";
import { isLocal, mode } from "@/lib/config";
import { supabase } from "@/lib/server/session";

export async function GET(req: Request) {
  if (mode() !== "live" || isLocal()) redirect("/sign-in");
  const code = new URL(req.url).searchParams.get("code");
  const { error } = code ? await (await supabase()).auth.exchangeCodeForSession(code) : { error: true };
  redirect(error ? "/sign-in?error=link" : safeNext((await cookies()).get("ww_next")?.value));
}
