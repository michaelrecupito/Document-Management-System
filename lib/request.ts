import "server-only";
import { headers } from "next/headers";

/**
 * Client IP and user agent for audit rows. On Vercel, x-forwarded-for is set by the platform
 * (client-supplied values are overwritten), and the first hop is the client.
 */
export async function requestContext(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const ip = first && isIp(first) ? first : null;
  const userAgent = h.get("user-agent")?.slice(0, 512) ?? null;
  return { ip, userAgent };
}

function isIp(value: string): boolean {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(value) || /^[0-9a-fA-F:]+$/.test(value);
}
