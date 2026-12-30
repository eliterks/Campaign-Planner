import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createToken, readToken } from "@/auth/session";
import type { Db } from "@/db";
import type { User } from "@/domain/types";
import * as campaignsRoute from "@/app/api/campaigns/route";
import * as sessionRoute from "@/app/api/session/route";
import { BRIEF, call, testDb, type Handler } from "./helpers";

let db: Db;
let marketing: User;
let advisor: User;

beforeAll(async () => {
  ({ db, marketing, advisor } = await testDb());
});
afterAll(() => db.close());

// Found on disk so that a new planner route cannot be added without being covered.
const apiDir = join(import.meta.dirname, "../src/app/api");
const plannerRoutes = (readdirSync(apiDir, { recursive: true }) as string[])
  .filter((file) => file.endsWith("route.ts") && !file.startsWith("public") && !file.startsWith("session"))
  .sort();

async function handlers() {
  const found: { name: string; method: string; handler: Handler }[] = [];
  for (const file of plannerRoutes) {
    const route = (await import(join(apiDir, file))) as Record<string, Handler>;
    for (const [method, handler] of Object.entries(route)) found.push({ name: `${method} ${file}`, method, handler });
  }
  return found;
}

describe("planner API access", () => {
  it("refuses an Admissions advisor on every planner route, and logs it", async () => {
    const all = await handlers();
    expect(all.length).toBeGreaterThanOrEqual(11);
    for (const { name, method, handler } of all) {
      const response = await call(handler, { as: advisor, method, body: method === "GET" ? undefined : {}, params: { id: 1, optionId: 1 } });
      expect(response.status, name).toBe(403);
    }
    const [{ count }] = await db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM audit_log WHERE action = 'access.denied' AND user_id = $1", [advisor.id]);
    expect(count).toBe(all.length);
  });

  it("requires a session on every planner route", async () => {
    for (const { name, method, handler } of await handlers()) {
      const response = await call(handler, { method, body: method === "GET" ? undefined : {}, params: { id: 1, optionId: 1 } });
      expect(response.status, name).toBe(401);
    }
  });

  it("ignores a forged or expired token", () => {
    const [payload] = createToken(marketing.id).split(".");
    expect(readToken(`${payload}.forged`)).toBeNull();
    expect(readToken(createToken(marketing.id, Date.now() - 9 * 60 * 60 * 1000))).toBeNull();
  });

  it("refuses a cross-site request even with a valid session", async () => {
    const response = await call(campaignsRoute.POST, {
      as: marketing, body: BRIEF, headers: { origin: "https://elsewhere.example", host: "localhost" },
    });
    expect(response.status).toBe(403);
  });

  it("signs in with the right password only", async () => {
    const wrong = await call(sessionRoute.POST as Handler, { body: { email: marketing.email, password: "nope" } });
    expect(wrong.status).toBe(401);
    const right = await call(sessionRoute.POST as Handler, { body: { email: marketing.email, password: "demo-pass-123" } });
    expect(right.status).toBe(200);
    expect(right.headers.get("set-cookie")).toContain("HttpOnly");
  });
});
