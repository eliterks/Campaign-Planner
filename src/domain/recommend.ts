import { CHANNEL_CEILING_CENTS, COST_PER_REGISTRATION_CENTS } from "./channels";
import { daysUntil } from "./time";
import { AUDIENCES, EVENT_TYPES, type Brief, type Channel } from "./types";

export type Recommendation = {
  channel: Channel;
  audience: string;
  reason: string;
  budgetCents: number;
  costPerRegistrationCents: number;
};

export function estimateRegistrations(budgetCents: number, costCents: number): number {
  return Math.floor(budgetCents / costCents);
}

/** Deterministic rules, so every number and reason can be explained and tested. */
export function recommend(brief: Brief, now = new Date()): Recommendation[] {
  const soon = daysUntil(brief, now) < 14;
  const senior = brief.audienceType === "professionals" || brief.audienceType === "graduate";
  const audience = AUDIENCES[brief.audienceType].toLowerCase();
  const event = EVENT_TYPES[brief.eventType].toLowerCase();

  type Draft = { channel: Channel; weight: number; audience: string; reasons: string[] };
  const drafts: Draft[] = [
    { channel: "google_search", weight: 0.35, audience: `People searching for ${brief.program} programs`, reasons: ["Reaches people who are already searching."] },
    { channel: "meta", weight: 0.35, audience: `${AUDIENCES[brief.audienceType]} with related interests`, reasons: ["Lowest paid cost per registration."] },
    { channel: "retargeting", weight: 0.1, audience: `Past visitors to ${brief.program} pages`, reasons: ["Brings back people who already showed interest."] },
    { channel: "email", weight: 0.0625, audience: "Opted-in inquiries already in your database", reasons: ["Cheapest registrations; the list is limited."] },
    { channel: "organic", weight: 0.0375, audience: "Followers of Connected University pages", reasons: ["Low-cost support for the paid channels."] },
  ];

  // LinkedIn is only worth it for career-stage audiences with enough budget to test it.
  if (senior && brief.budgetCents >= 100_000) {
    drafts[1].weight -= 0.05;
    drafts.splice(2, 0, { channel: "linkedin", weight: 0.15, audience: `${AUDIENCES[brief.audienceType]} filtered by job title and industry`, reasons: [`Job-title targeting suits ${audience}.`] });
  }

  const boost = (channel: Channel, extra: number, reason: string) => {
    const draft = drafts.find((d) => d.channel === channel);
    if (draft) {
      draft.weight += extra;
      draft.reasons.push(reason);
    }
  };
  if (soon) {
    boost("google_search", 0.05, "Raised: the event is under 14 days away.");
    boost("retargeting", 0.05, "Raised: warm visitors register fastest.");
  }
  if (brief.eventType === "open_house" && brief.audienceType === "school_leavers") {
    boost("meta", 0.1, `Raised: a ${event} for school leavers does well on social.`);
  }

  const budgets = allocate(brief.budgetCents, drafts);
  return drafts.map((d, i) => ({
    channel: d.channel,
    audience: d.audience,
    reason: d.reasons.join(" "),
    budgetCents: budgets[i],
    costPerRegistrationCents: COST_PER_REGISTRATION_CENTS[d.channel],
  }));
}

/** Splits the budget in whole dollars by weight, respecting channel ceilings. */
function allocate(totalCents: number, drafts: { channel: Channel; weight: number }[]): number[] {
  const total = Math.floor(totalCents / 100);
  const weightSum = drafts.reduce((sum, d) => sum + d.weight, 0);
  const dollars = drafts.map((d) => {
    const ceiling = (CHANNEL_CEILING_CENTS[d.channel] ?? Infinity) / 100;
    return Math.min(Math.floor((total * d.weight) / weightSum + 1e-6), ceiling);
  });

  // Whatever the ceilings and rounding left over goes to the uncapped channels.
  const open = drafts.map((d, i) => ({ d, i })).filter(({ d }) => !CHANNEL_CEILING_CENTS[d.channel]);
  const openWeight = open.reduce((sum, { d }) => sum + d.weight, 0);
  const leftover = total - dollars.reduce((a, b) => a + b, 0);
  for (const { d, i } of open) dollars[i] += Math.floor((leftover * d.weight) / openWeight);
  const largest = open.reduce((best, x) => (dollars[x.i] > dollars[best] ? x.i : best), open[0].i);
  dollars[largest] += total - dollars.reduce((a, b) => a + b, 0);

  return dollars.map((value) => value * 100);
}

export type PlanSummary = {
  spendCents: number;
  registrations: number;
  shortfall: number;
  /** Extra spend on the cheapest channel without a ceiling that would close the gap. */
  closeGap: { channel: Channel; extraCents: number } | null;
  overBudget: boolean;
};

export function summarisePlan(
  options: { channel: Channel; budgetCents: number; costPerRegistrationCents: number; selected: boolean }[],
  brief: { registrationGoal: number; budgetCents: number },
): PlanSummary {
  const chosen = options.filter((o) => o.selected);
  const spendCents = chosen.reduce((sum, o) => sum + o.budgetCents, 0);
  const registrations = chosen.reduce((sum, o) => sum + estimateRegistrations(o.budgetCents, o.costPerRegistrationCents), 0);
  const shortfall = Math.max(0, brief.registrationGoal - registrations);
  const cheapest = chosen
    .filter((o) => !CHANNEL_CEILING_CENTS[o.channel])
    .sort((a, b) => a.costPerRegistrationCents - b.costPerRegistrationCents)[0];
  let closeGap: PlanSummary["closeGap"] = null;
  if (shortfall && cheapest) {
    const target = estimateRegistrations(cheapest.budgetCents, cheapest.costPerRegistrationCents) + shortfall;
    closeGap = { channel: cheapest.channel, extraCents: target * cheapest.costPerRegistrationCents - cheapest.budgetCents };
  }
  return { spendCents, registrations, shortfall, closeGap, overBudget: spendCents > brief.budgetCents };
}
