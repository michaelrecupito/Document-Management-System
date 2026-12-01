import "server-only";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { requestContext } from "@/lib/request";

/**
 * Server-written audit row for actions that happen outside the database (MFA reset, auth
 * bans, session revocation). Database changes are audited by triggers instead.
 * Never put secrets, tokens or signed URLs in `details`.
 */
export async function logAuditEvent(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details?: Record<string, Json>;
}): Promise<void> {
  const { ip, userAgent } = await requestContext();
  const { error } = await createAdminClient()
    .from("audit_events")
    .insert({
      actor_id: input.actorId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      ip_address: ip,
      user_agent: userAgent,
      details: input.details ?? {},
    });
  if (error) {
    // The audit write failing must be visible to the caller; do not swallow it.
    throw new Error(`audit write failed: ${error.message}`);
  }
}
