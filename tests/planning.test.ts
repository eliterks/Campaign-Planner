import { describe, expect, it } from "vitest";
import { briefSchema } from "@/domain/brief";
import { parseQuickBrief } from "@/domain/quickbrief";
import { recommend, summarisePlan } from "@/domain/recommend";
import { BRIEF, nextYear } from "./helpers";

const wellBefore = new Date(`${nextYear}-01-05T12:00:00Z`);
const plan = (brief = BRIEF) => recommend(brief, wellBefore).map((o) => ({ ...o, selected: true }));

describe("recommendations", () => {
  it("splits the whole budget and estimates budget ÷ cost per registration", () => {
    const options = plan();
    expect(Object.fromEntries(options.map((o) => [o.channel, o.budgetCents / 100]))).toEqual({
      google_search: 1400, meta: 1200, linkedin: 600, retargeting: 400, email: 250, organic: 150,
    });
    expect(summarisePlan(options, BRIEF)).toMatchObject({ spendCents: 400_000, registrations: 89, shortfall: 11, overBudget: false });
  });

  it("says how much more spend would close the gap", () => {
    const { closeGap } = summarisePlan(plan(), BRIEF);
    const topped = plan().map((o) => (o.channel === closeGap!.channel ? { ...o, budgetCents: o.budgetCents + closeGap!.extraCents } : o));
    expect(summarisePlan(topped, BRIEF).shortfall).toBe(0);
  });

  it.each([10_000, 99_900, 400_000, 5_000_000])("keeps 4 to 6 options within a budget of %i cents", (budgetCents) => {
    const options = plan({ ...BRIEF, budgetCents });
    expect(options.length).toBeGreaterThanOrEqual(4);
    expect(options.length).toBeLessThanOrEqual(6);
    expect(options.every((o) => o.budgetCents >= 0 && o.audience && o.reason)).toBe(true);
    expect(options.reduce((sum, o) => sum + o.budgetCents, 0)).toBe(budgetCents);
  });

  it("offers LinkedIn only to career-stage audiences", () => {
    expect(plan({ ...BRIEF, audienceType: "school_leavers" }).map((o) => o.channel)).not.toContain("linkedin");
  });
});

describe("brief", () => {
  it("rejects a past date and a date that does not exist", () => {
    expect(briefSchema.safeParse(BRIEF).success).toBe(true);
    expect(briefSchema.safeParse({ ...BRIEF, eventLocal: "2020-01-01T10:00" }).success).toBe(false);
    expect(briefSchema.safeParse({ ...BRIEF, eventLocal: `${nextYear}-02-31T10:00` }).success).toBe(false);
  });

  it("reads the example sentence from the assignment", () => {
    expect(parseQuickBrief("Plan a webinar for the Online MBA on Jan 14 with $4,000", new Date(2026, 11, 29))).toMatchObject({
      eventType: "webinar", program: "Online MBA", eventLocal: "2027-01-14T18:00", budgetCents: 400_000, audienceType: "professionals",
    });
  });
});
