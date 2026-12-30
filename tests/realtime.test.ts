import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createRealtimeClient } from "@neon/realtime/client";
import { createRealtime, rawSql } from "@neon/realtime/server";
import { afterAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/db";
import type { AuditRow } from "@/services/audit";

function readEnvLocal(): Record<string, string> {
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return {};
  const out: Record<string, string> = {};
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (val) out[key] = val;
  }
  return out;
}

const localEnv = readEnvLocal();
const databaseUrl = process.env.DATABASE_URL || localEnv.DATABASE_URL;
const realtimeUrl = process.env.NEON_REALTIME_URL || localEnv.NEON_REALTIME_URL;
const realtimeSecret = process.env.NEON_REALTIME_SECRET || localEnv.NEON_REALTIME_SECRET;

function dbNameFromUrl(url: string | undefined): string {
  if (!url) return "neondb";
  try {
    return new URL(url).pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

describe.skipIf(!databaseUrl || !realtimeUrl || !realtimeSecret)("Neon Realtime live query", () => {
  let db: Db | undefined;

  afterAll(async () => {
    await db?.close();
  });

  it("seals a query on the server and receives an inserted row via the Realtime client", async () => {
    db = await createDb({ url: databaseUrl });
    const realtime = createRealtime({ secret: realtimeSecret!, db: dbNameFromUrl(databaseUrl) });
    const query = rawSql<AuditRow>(
      `SELECT a.id, a.at, a.action, a.entity, a.entity_id AS "entityId", a.campaign_id AS "campaignId", a.details, u.email AS "user"
         FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
        ORDER BY a.id DESC LIMIT 50`,
    );
    const sealed = await realtime.seal({ query });

    const client = createRealtimeClient({ url: realtimeUrl! });

    const marker = `probe-${Date.now()}`;
    const sub = client.subscribe(sealed);

    try {
      // Wait for the subscription to reach live status with its initial snapshot.
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out waiting for initial Realtime snapshot")), 15_000);
        const stopChange = sub.onChange((snapshot) => {
          if (snapshot.status === "live" && snapshot.data !== undefined) {
            clearTimeout(timer);
            stopChange();
            resolve();
          } else if (snapshot.status === "error") {
            clearTimeout(timer);
            stopChange();
            reject(snapshot.error);
          }
        });
      });

      const received = new Promise<AuditRow>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out waiting for Realtime insert event")), 15_000);
        const stop = sub.onChange((snapshot) => {
          if (snapshot.status === "error") {
            clearTimeout(timer);
            stop();
            reject(snapshot.error);
            return;
          }
          const match = snapshot.data?.find((r) => (r.details as { probe?: string })?.probe === marker);
          if (match) {
            clearTimeout(timer);
            stop();
            resolve(match);
          }
        });
      });

      await db.query(
        "INSERT INTO audit_log (user_id, action, entity, details) VALUES ($1, $2, $3, $4::text::jsonb)",
        [null, "realtime.test", "system", JSON.stringify({ probe: marker })],
      );

      const row = await received;
      expect(row.action).toBe("realtime.test");
      expect((row.details as { probe?: string }).probe).toBe(marker);
    } finally {
      sub.unsubscribe();
      await client.close();
    }
  }, 35_000);
});
