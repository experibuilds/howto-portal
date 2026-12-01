import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a server component: middleware refreshes the session */
        }
      },
    },
  });
}

/** Returns the signed-in admin ({ id, email }) or null. Admin = row in public.admins, checked by the DB itself
 *  (the RPC runs with the verified JWT). getClaims verifies the token locally, so no extra trip to Supabase Auth.
 *  Cached per request: layout + server actions share one check. */
export const currentAdmin = cache(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: ok } = await sb.rpc("is_admin");
  return ok ? { id: claims.sub as string, email: (claims.email as string | undefined) ?? "" } : null;
});
