import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import type { User } from "@/domain/types";
import * as registerRoute from "@/app/api/public/[slug]/register/route";
import { call, flow, testDb } from "./helpers";

let db: Db;
let marketing: User;
let campaignId: number;
let slug: string;

beforeAll(async () => {
  ({ db, marketing } = await testDb());
  const planner = flow(marketing);
  campaignId = await planner.create();
  slug = (await planner.get(campaignId)).campaign.slug;
});
afterAll(() => db.close());

const signUp = (body: object) => call(registerRoute.POST, { params: { slug }, body });
const person = { name: "Sam Sample", email: "sam@example.edu", consent: true };

describe("public registration", () => {
  it("is closed until the campaign launches", async () => {
    expect((await signUp(person)).status).toBe(404);
    const planner = flow(marketing);
    await planner.approvePlan(campaignId);
    await planner.approveAll(campaignId);
    await planner.launch(campaignId);
    expect((await signUp(person)).status).toBe(200);
  });

  it("requires consent and an example.edu address", async () => {
    expect((await signUp({ ...person, consent: false })).status).toBe(422);
    expect((await signUp({ ...person, email: "sam@gmail.com" })).status).toBe(422);
  });

  it("stores one row per address, with the consent wording", async () => {
    expect((await signUp({ ...person, email: "SAM@example.edu" })).status).toBe(200);
    const rows = await db.query<{ consent_text: string }>("SELECT consent_text FROM registrations WHERE campaign_id = $1", [campaignId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].consent_text).toMatch(/email/i);
  });
});
