#!/usr/bin/env node
// One-time setup: invites the first Admin. Refuses if an Admin already exists.
//
//   SITE_URL=... NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/bootstrap-admin.mjs admin@yourcompany.com "Full Name"
//
// Reads the same variables as the app (from the environment, or .env.local if present).
// The invited Admin then sets a password and an authenticator app from the email link.
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const [email, fullName] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const siteUrl = process.env.SITE_URL;

if (!email || !fullName) {
  console.error('Usage: node scripts/bootstrap-admin.mjs <email> "<full name>"');
  process.exit(1);
}
if (!url || !key || !siteUrl) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SITE_URL.");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { error: rpcError } = await supabase.rpc("bootstrap_admin_invitation", { p_email: email, p_full_name: fullName });
if (rpcError) {
  console.error(`Could not create the invitation: ${rpcError.message}`);
  process.exit(1);
}

const { error } = await supabase.auth.admin.inviteUserByEmail(email, { redirectTo: new URL("/accept-invite", siteUrl).toString() });
if (error) {
  console.error(`Invitation created, but the email failed: ${error.message}`);
  process.exit(1);
}
console.log(`Invitation sent to ${email}. Open the email to set a password and an authenticator app.`);
