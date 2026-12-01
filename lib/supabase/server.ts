import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * User-scoped Supabase client. Runs as the signed-in employee, so Row-Level Security applies.
 * Use this for everything except the few service-role cases in lib/supabase/admin.ts.
 */
export async function createClient() {
  // Read cookies first: it marks the route as dynamic before any env access.
  const cookieStore = await cookies();
  const env = publicEnv();

  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes
          // the session cookie on the next request, so this is safe to ignore.
        }
      },
    },
  });
}
