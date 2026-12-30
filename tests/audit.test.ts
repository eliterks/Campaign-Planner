import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import type { User } from "@/domain/types";
import { listAudit } from "@/services/audit";
import { flow, testDb } from "./helpers";

let db: Db;
let marketing: User;

beforeAll(async () => {
  ({ db, marketing } = await testDb());
});
afterAll(() => db.close());

describe("audit log", () => {
  it("records every approval, edit and launch with user, time and action", async () => {
    const planner = flow(marketing);
    const id = await planner.create();
    await planner.approvePlan(id);
    const landing = (await planner.get(id)).assets.find((a) => a.type === "landing")!;
    await planner.edit(landing.id, landing.version, { ...landing.content, headline: "Edited headline" });
    await planner.approveAll(id);
    await planner.launch(id);

    const rows = (await listAudit(db, id)).reverse();
    const drafts = (await planner.get(id)).assets.length;
    expect(rows.map((r) => r.action)).toEqual([
      "campaign.created", "plan.approved", "asset.edited", ...Array(drafts).fill("asset.approved"), "campaign.launched",
    ]);
    for (const row of rows) {
      expect(row.user).toBe(marketing.email);
      expect(new Date(row.at).getTime()).toBeGreaterThan(0);
    }
    expect(rows.find((r) => r.action === "asset.edited")!.details).toMatchObject({ after: { headline: "Edited headline" } });
  });

  it("cannot be changed or deleted, even with SQL", async () => {
    await expect(db.query("UPDATE audit_log SET action = 'x'")).rejects.toThrow("append-only");
    await expect(db.query("DELETE FROM audit_log")).rejects.toThrow("append-only");
  });
});
