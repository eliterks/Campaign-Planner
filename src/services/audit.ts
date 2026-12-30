import type { Queryable } from "@/db";
import type { AuditRef } from "./errors";

export async function writeAudit(db: Queryable, userId: number | null, entry: AuditRef): Promise<void> {
  await db.query(
    "INSERT INTO audit_log (user_id, action, entity, entity_id, campaign_id, details) VALUES ($1, $2, $3, $4, $5, $6::text::jsonb)",
    [userId, entry.action, entry.entity, entry.entityId ?? null, entry.campaignId ?? null, JSON.stringify(entry.details ?? {})],
  );
}

export type AuditRow = { id: number; at: Date; action: string; entity: string; entityId: number | null; campaignId: number | null; details: object; user: string | null };

export function listAudit(db: Queryable, campaignId?: number): Promise<AuditRow[]> {
  return db.query<AuditRow>(
    `SELECT a.id, a.at, a.action, a.entity, a.entity_id AS "entityId", a.campaign_id AS "campaignId", a.details, u.email AS "user"
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
      WHERE $1::int IS NULL OR a.campaign_id = $1
      ORDER BY a.id DESC LIMIT 200`,
    [campaignId ?? null],
  );
}
