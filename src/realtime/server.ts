import { createRealtime, rawSql } from "@neon/realtime/server";
import type { AuditRow } from "@/services/audit";

function dbName(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return "neondb";
  try {
    return new URL(url).pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

export function isRealtimeConfigured(): boolean {
  return Boolean(process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET);
}

/** Server-side Neon Realtime instance (supports sealing and direct server subscriptions). */
export function getRealtimeServer() {
  const secret = process.env.NEON_REALTIME_SECRET;
  const url = process.env.NEON_REALTIME_URL;
  if (!secret || !url) {
    throw new Error("NEON_REALTIME_URL and NEON_REALTIME_SECRET must be configured");
  }
  return createRealtime({ url, secret, db: dbName() });
}

/** Live query for the latest 200 audit log events, keyed by audit_log.id. */
export function auditLiveQuery(campaignId?: number) {
  return rawSql<AuditRow>(
    `SELECT a.id, a.at, a.action, a.entity, a.entity_id AS "entityId", a.campaign_id AS "campaignId", a.details, u.email AS "user"
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
      WHERE $1::int IS NULL OR a.campaign_id = $1
      ORDER BY a.id DESC LIMIT 200`,
    [campaignId ?? null],
  );
}
