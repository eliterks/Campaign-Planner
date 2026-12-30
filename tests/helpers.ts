import { createToken, SESSION_COOKIE } from "@/auth/session";
import { createDb, setDb, type Db } from "@/db";
import type { Brief, User } from "@/domain/types";
import type { CampaignDetail } from "@/services/campaigns";

import * as approveAssetRoute from "@/app/api/assets/[id]/approve/route";
import * as assetRoute from "@/app/api/assets/[id]/route";
import * as approvePlanRoute from "@/app/api/campaigns/[id]/approve-plan/route";
import * as launchRoute from "@/app/api/campaigns/[id]/launch/route";
import * as optionRoute from "@/app/api/campaigns/[id]/options/[optionId]/route";
import * as campaignRoute from "@/app/api/campaigns/[id]/route";
import * as campaignsRoute from "@/app/api/campaigns/route";

export const nextYear = new Date().getFullYear() + 1;

export const BRIEF: Brief = {
  eventType: "webinar",
  program: "Online MBA",
  title: "Online MBA Webinar",
  eventLocal: `${nextYear}-03-14T18:00`,
  timeZone: "America/New_York",
  audienceType: "professionals",
  audienceNotes: "",
  registrationGoal: 100,
  budgetCents: 400_000,
};

export type Handler = (req: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

export async function call(handler: Handler, options: { as?: User; method?: string; body?: unknown; params?: Record<string, string | number>; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.as) headers.cookie = `${SESSION_COOKIE}=${createToken(options.as.id)}`;
  const method = options.method ?? "POST";
  const request = new Request("http://localhost/api", {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const params = Object.fromEntries(Object.entries(options.params ?? {}).map(([k, v]) => [k, String(v)]));
  const response = await handler(request, { params: Promise.resolve(params) });
  return { status: response.status, body: await response.json(), headers: response.headers };
}

/** A fresh in-memory database with the two demo users. */
export async function testDb() {
  const db = await createDb();
  setDb(db);
  const users = await db.query<User>("SELECT id, email, name, role FROM users");
  return {
    db,
    marketing: users.find((u) => u.role === "marketing")!,
    advisor: users.find((u) => u.role === "advisor")!,
  };
}

/** Drives the real route handlers, the same way the UI does. */
export function flow(user: User) {
  const get = async (id: number) => (await call(campaignRoute.GET, { as: user, method: "GET", params: { id } })).body as CampaignDetail;
  return {
    get,
    create: async (brief: Brief = BRIEF) => (await call(campaignsRoute.POST, { as: user, body: brief })).body.id as number,
    setOption: (id: number, optionId: number, version: number, change: object) =>
      call(optionRoute.PATCH, { as: user, method: "PATCH", params: { id, optionId }, body: { version, ...change } }),
    approvePlan: async (id: number) => call(approvePlanRoute.POST, { as: user, params: { id }, body: { version: (await get(id)).campaign.version } }),
    edit: (assetId: number, version: number, content: unknown) =>
      call(assetRoute.PATCH, { as: user, method: "PATCH", params: { id: assetId }, body: { version, content } }),
    approve: (assetId: number, version: number) => call(approveAssetRoute.POST, { as: user, params: { id: assetId }, body: { version } }),
    approveAll: async (id: number) => {
      for (const a of (await get(id)).assets) await call(approveAssetRoute.POST, { as: user, params: { id: a.id }, body: { version: a.version } });
    },
    launch: async (id: number, seen?: { id: number; version: number }[]) =>
      call(launchRoute.POST, {
        as: user,
        params: { id },
        body: { confirm: true, seen: seen ?? (await get(id)).assets.map((a) => ({ id: a.id, version: a.version })) },
      }),
  };
}

export const actions = async (db: Db, campaignId: number) =>
  (await db.query<{ action: string }>("SELECT action FROM audit_log WHERE campaign_id = $1 ORDER BY id", [campaignId])).map((r) => r.action);
