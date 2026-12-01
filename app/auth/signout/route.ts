import type { NextRequest } from "next/server";
import { redirectTo } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = request.nextUrl.searchParams.get("reason") === "inactive" ? "inactive" : "signed_out";
  return redirectTo(`/login?notice=${reason}`);
}

// POST from the sign-out button; GET when requireUser() finds an inactive account.
export const POST = signOut;
export const GET = signOut;
