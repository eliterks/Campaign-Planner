import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import type { User } from "@/domain/types";
import { BRIEF, actions, flow, testDb } from "./helpers";

let db: Db;
let marketing: User;
let planner: ReturnType<typeof flow>;

beforeAll(async () => {
  ({ db, marketing } = await testDb());
  planner = flow(marketing);
});
afterAll(() => db.close());

async function drafted() {
  const id = await planner.create();
  expect((await planner.approvePlan(id)).status).toBe(200);
  return id;
}
const find = async (id: number, type: string, channel = "") => (await planner.get(id)).assets.find((a) => a.type === type && a.channel === channel)!;

describe("gate 1: the plan", () => {
  it("writes no drafts before approval, then one per channel plus landing page and form", async () => {
    const id = await planner.create();
    const before = await planner.get(id);
    expect(before.assets).toEqual([]);
    expect(before.options.length).toBeGreaterThanOrEqual(4);
    expect(before.options.length).toBeLessThanOrEqual(6);

    await planner.approvePlan(id);
    const after = await planner.get(id);
    expect(after.assets).toHaveLength(after.options.length + 2);
    expect(after.assets.flatMap((a) => a.issues)).toEqual([]);
  });

  it("refuses a plan that costs more than the budget", async () => {
    const id = await planner.create();
    const { campaign, options } = await planner.get(id);
    await planner.setOption(id, options[0].id, campaign.version, { budgetCents: BRIEF.budgetCents });
    const response = await planner.approvePlan(id);
    expect(response.status).toBe(409);
    expect(response.body.error).toContain("more than the paid budget");
    expect((await planner.get(id)).assets).toEqual([]);
    expect(await actions(db, id)).toContain("plan.approval_blocked");
  });

  it("removes draft approvals when the plan changes, and drops ads for dropped channels", async () => {
    const id = await drafted();
    await planner.approveAll(id);
    const { campaign, options } = await planner.get(id);
    await planner.setOption(id, options[0].id, campaign.version, { selected: false });
    const changed = await planner.get(id);
    expect(changed.assets.some((a) => a.approved)).toBe(false);
    expect((await planner.launch(id)).status).toBe(409);

    await planner.approvePlan(id);
    expect((await planner.get(id)).assets.map((a) => a.channel)).not.toContain(options[0].channel);
  });
});

describe("approving drafts", () => {
  it("saves an over-limit edit but refuses to approve it", async () => {
    const id = await drafted();
    const ad = await find(id, "ad", "google_search");
    const content = ad.content as { headlines: string[]; descriptions: string[] };
    await planner.edit(ad.id, ad.version, { ...content, headlines: ["x".repeat(31), ...content.headlines.slice(1)] });

    const saved = await find(id, "ad", "google_search");
    const response = await planner.approve(saved.id, saved.version);
    expect(response.status).toBe(422);
    expect(response.body.issues[0]).toMatchObject({ rule: "length", field: "headlines.0" });
    expect((await find(id, "ad", "google_search")).approved).toBe(false);
    expect(await actions(db, id)).toContain("asset.approval_blocked");
  });

  it("refuses a form without email consent", async () => {
    const id = await drafted();
    const form = await find(id, "form");
    const content = form.content as { consent: { enabled: boolean; label: string } };
    await planner.edit(form.id, form.version, { ...content, consent: { ...content.consent, enabled: false } });
    const response = await planner.approve(form.id, form.version + 1);
    expect(response.status).toBe(422);
    expect(response.body.issues[0].rule).toBe("consent");
  });

  it("removes approval when an approved draft is edited", async () => {
    const id = await drafted();
    const landing = await find(id, "landing");
    await planner.approve(landing.id, landing.version);
    expect((await find(id, "landing")).approved).toBe(true);
    await planner.edit(landing.id, landing.version, { ...landing.content, headline: "A new headline" });
    expect((await find(id, "landing")).approved).toBe(false);
  });

  it("will not approve a version the user has not seen", async () => {
    const id = await drafted();
    const landing = await find(id, "landing");
    await planner.edit(landing.id, landing.version, { ...landing.content, headline: "Changed in another tab" });
    const response = await planner.approve(landing.id, landing.version);
    expect(response.status).toBe(409);
    expect((await find(id, "landing")).approved).toBe(false);
  });
});

describe("gate 2: launch", () => {
  it("is refused while any one draft is unapproved", async () => {
    const id = await drafted();
    const { assets } = await planner.get(id);
    for (const a of assets.slice(1)) await planner.approve(a.id, a.version);

    const response = await planner.launch(id);
    expect(response.status).toBe(409);
    expect(response.body.error).toContain("is not approved");
    expect((await planner.get(id)).campaign.status).toBe("drafting");
    expect(await actions(db, id)).toContain("campaign.launch_blocked");
  });

  it("is refused when the confirmation showed older drafts", async () => {
    const id = await drafted();
    await planner.approveAll(id);
    const seen = (await planner.get(id)).assets.map((a) => ({ id: a.id, version: a.version - 1 }));
    expect((await planner.launch(id, seen)).status).toBe(409);
  });

  it("lists what went live, then makes the campaign read-only", async () => {
    const id = await drafted();
    await planner.approveAll(id);
    const launched = await planner.launch(id);
    expect(launched.status).toBe(200);
    const { assets, options, campaign } = await planner.get(id);
    expect(launched.body.live).toHaveLength(assets.length);
    expect(campaign.status).toBe("launched");

    expect((await planner.launch(id)).status).toBe(409);
    expect((await planner.edit(assets[0].id, assets[0].version, assets[0].content)).status).toBe(409);
    expect((await planner.setOption(id, options[0].id, campaign.version, { selected: false })).status).toBe(409);
  });
});
