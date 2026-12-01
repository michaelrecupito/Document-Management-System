import { readFileSync, existsSync } from "node:fs";

// Load .env.local (local Supabase keys) without adding a dotenv dependency.
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
