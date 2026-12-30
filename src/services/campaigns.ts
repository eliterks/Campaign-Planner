import { randomBytes } from "node:crypto";
import type { Db, Queryable } from "@/db";
import { checkAsset } from "@/domain/checks";
import type { AssetContent } from "@/domain/content";
import { recommend, summarisePlan, type PlanSummary } from "@/domain/recommend";
import type { AssetType, Brief, Channel, Issue, User } from "@/domain/types";
import { getGenerator } from "@/generation";
import type { TextGenerator } from "@/generation/types";
import { writeAudit } from "./audit";
import { AppError } from "./errors";
import { assertMarketing } from "./roles";

export type Campaign = Brief & {
  id: number; status: "planning" | "drafting" | "launched"; version: number; slug: string; launchedAt: Date | null;
};
export type Option = { id: number; channel: Channel; audience: string; reason: string; budgetCents: number; costPerRegistrationCents: number; selected: boolean };
export type Asset = {
  id: number; campaignId: number; type: AssetType; channel: Channel | ""; content: AssetContent; version: number;
  approved: boolean; generator: string; issues: Issue[];
};
export type CampaignDetail = { campaign: Campaign; options: Option[]; assets: Asset[]; summary: PlanSummary; registrations: number };

const CAMPAIGN_COLUMNS = `id, title, event_type AS "eventType", program, event_local AS "eventLocal", time_zone AS "timeZone",
  audience_type AS "audienceType", audience_notes AS "audienceNotes", registration_goal AS "registrationGoal",
  budget_cents AS "budgetCents", status, version, slug, launched_at AS "launchedAt"`;

/** Reads the campaign; with `lock`, holds it so changes to one campaign happen one at a time. */
export async function findCampaign(db: Queryable, id: number, lock = false): Promise<Campaign> {
  const [row] = await db.query<Campaign>(`SELECT ${CAMPAIGN_COLUMNS} FROM campaigns WHERE id = $1 ${lock ? "FOR UPDATE" : ""}`, [id]);
  if (!row) throw new AppError(404, "Campaign not found");
  return row;
}

export function assertEditable(campaign: Campaign): void {
  if (campaign.status === "launched") throw new AppError(409, "This campaign has launched and can no longer be changed");
}

function assertVersion(campaign: Campaign, version: number): void {
  if (campaign.version !== version) throw new AppError(409, "This campaign changed since you loaded it. Reload and try again.");
}

export function findOptions(db: Queryable, campaignId: number): Promise<Option[]> {
  return db.query<Option>(
    `SELECT id, channel, audience, reason, budget_cents AS "budgetCents", cpr_cents AS "costPerRegistrationCents", selected
       FROM channel_options WHERE campaign_id = $1 ORDER BY id`,
    [campaignId],
  );
}

export async function findAssets(db: Queryable, campaignId: number): Promise<Asset[]> {
  const rows = await db.query<Omit<Asset, "issues">>(
    `SELECT id, campaign_id AS "campaignId", type, channel, content, version, generator,
            coalesce(approved_version = version, false) AS approved
       FROM assets WHERE campaign_id = $1
      ORDER BY CASE type WHEN 'ad' THEN 0 WHEN 'landing' THEN 1 ELSE 2 END, id`,
    [campaignId],
  );
  return rows.map((row) => ({ ...row, issues: checkAsset(row, row.content) }));
}

export async function getCampaign(db: Db, user: User, id: number): Promise<CampaignDetail> {
  assertMarketing(user);
  const campaign = await findCampaign(db, id);
  const options = await findOptions(db, id);
  const assets = await findAssets(db, id);
  const [{ count }] = await db.query<{ count: number }>("SELECT count(*)::int AS count FROM registrations WHERE campaign_id = $1", [id]);
  return { campaign, options, assets, summary: summarisePlan(options, campaign), registrations: count };
}

export function listCampaigns(db: Db, user: User) {
  assertMarketing(user);
  return db.query<Campaign>(`SELECT ${CAMPAIGN_COLUMNS} FROM campaigns ORDER BY id DESC LIMIT 100`);
}

async function insertOptions(tx: Queryable, campaignId: number, brief: Brief) {
  for (const o of recommend(brief)) {
    await tx.query(
      "INSERT INTO channel_options (campaign_id, channel, audience, reason, budget_cents, cpr_cents) VALUES ($1, $2, $3, $4, $5, $6)",
      [campaignId, o.channel, o.audience, o.reason, o.budgetCents, o.costPerRegistrationCents],
    );
  }
}

const briefValues = (b: Brief) => [b.title, b.eventType, b.program, b.eventLocal, b.timeZone, b.audienceType, b.audienceNotes, b.registrationGoal, b.budgetCents];

export async function createCampaign(db: Db, user: User, brief: Brief): Promise<{ id: number }> {
  assertMarketing(user);
  const words = brief.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const slug = `${words || "event"}-${randomBytes(4).toString("hex")}`;
  return db.transaction(async (tx) => {
    const [{ id }] = await tx.query<{ id: number }>(
      `INSERT INTO campaigns (title, event_type, program, event_local, time_zone, audience_type, audience_notes, registration_goal, budget_cents, slug, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [...briefValues(brief), slug, user.id],
    );
    await insertOptions(tx, id, brief);
    await writeAudit(tx, user.id, { action: "campaign.created", entity: "campaign", entityId: id, campaignId: id, details: brief });
    return { id };
  });
}

/** A new brief invalidates the plan and every draft written from the old one. */
export async function updateBrief(db: Db, user: User, id: number, version: number, brief: Brief): Promise<void> {
  assertMarketing(user);
  await db.transaction(async (tx) => {
    const campaign = await findCampaign(tx, id, true);
    assertEditable(campaign);
    assertVersion(campaign, version);
    await tx.query(
      `UPDATE campaigns SET title=$1, event_type=$2, program=$3, event_local=$4, time_zone=$5, audience_type=$6,
              audience_notes=$7, registration_goal=$8, budget_cents=$9, status='planning', version=version+1 WHERE id=$10`,
      [...briefValues(brief), id],
    );
    await tx.query("DELETE FROM assets WHERE campaign_id = $1", [id]);
    await tx.query("DELETE FROM channel_options WHERE campaign_id = $1", [id]);
    await insertOptions(tx, id, brief);
    await writeAudit(tx, user.id, { action: "brief.edited", entity: "campaign", entityId: id, campaignId: id, details: brief });
  });
}

/** Changing the plan keeps draft text but removes its approvals. */
export async function updateOption(
  db: Db, user: User, id: number, optionId: number, version: number, change: { selected?: boolean; budgetCents?: number },
): Promise<void> {
  assertMarketing(user);
  await db.transaction(async (tx) => {
    const campaign = await findCampaign(tx, id, true);
    assertEditable(campaign);
    assertVersion(campaign, version);
    const [option] = await tx.query<{ channel: string }>(
      `UPDATE channel_options SET selected = coalesce($1, selected), budget_cents = coalesce($2, budget_cents)
        WHERE id = $3 AND campaign_id = $4 RETURNING channel`,
      [change.selected ?? null, change.budgetCents ?? null, optionId, id],
    );
    if (!option) throw new AppError(404, "Channel option not found");
    await tx.query("UPDATE campaigns SET status = 'planning', version = version + 1 WHERE id = $1", [id]);
    await tx.query("UPDATE assets SET approved_version = NULL, approved_by = NULL, approved_at = NULL WHERE campaign_id = $1", [id]);
    await writeAudit(tx, user.id, { action: "plan.edited", entity: "campaign", entityId: id, campaignId: id, details: { channel: option.channel, ...change } });
  });
}

/** Gate 1: approves the plan and writes a draft for anything that lacks one. */
export async function approvePlan(db: Db, user: User, id: number, version: number, generator: TextGenerator = getGenerator()): Promise<void> {
  assertMarketing(user);
  const campaign = await findCampaign(db, id);
  assertEditable(campaign);
  assertVersion(campaign, version);
  const selected = (await findOptions(db, id)).filter((o) => o.selected);
  const summary = summarisePlan(selected, campaign);
  const refuse = (message: string) =>
    new AppError(409, message, undefined, { action: "plan.approval_blocked", entity: "campaign", entityId: id, campaignId: id, details: { message } });
  if (!selected.length) throw refuse("Select at least one channel");
  if (selected.some((o) => o.budgetCents <= 0)) throw refuse("Every selected channel needs a budget above $0");
  if (summary.overBudget) throw refuse("The selected channels cost more than the paid budget");

  // Generation can be slow (LLM), so it happens before the transaction opens.
  const existing = new Set((await findAssets(db, id)).map((a) => `${a.type}:${a.channel}`));
  const wanted = [
    ...selected.map((o) => ({ type: "ad" as const, channel: o.channel })),
    { type: "landing" as const, channel: "" as const },
    { type: "form" as const, channel: "" as const },
  ];
  const drafts = await Promise.all(
    wanted
      .filter((w) => !existing.has(`${w.type}:${w.channel}`))
      .map(async (kind) => ({ ...kind, ...(await generator.generate({ ...kind, brief: campaign, variant: 0 })) })),
  );

  await db.transaction(async (tx) => {
    assertVersion(await findCampaign(tx, id, true), version);
    for (const d of drafts) {
      await tx.query("INSERT INTO assets (campaign_id, type, channel, content, generator) VALUES ($1, $2, $3, $4::text::jsonb, $5)", [
        id, d.type, d.channel, JSON.stringify(d.content), d.generator,
      ]);
    }
    await tx.query("DELETE FROM assets WHERE campaign_id = $1 AND type = 'ad' AND NOT (channel = ANY($2))", [id, selected.map((o) => o.channel)]);
    await tx.query("UPDATE campaigns SET status = 'drafting', version = version + 1 WHERE id = $1", [id]);
    await writeAudit(tx, user.id, {
      action: "plan.approved", entity: "campaign", entityId: id, campaignId: id,
      details: { channels: selected.map((o) => ({ channel: o.channel, budgetCents: o.budgetCents })), estimatedRegistrations: summary.registrations },
    });
  });
}

export function listRegistrations(db: Db, user: User, campaignId: number) {
  assertMarketing(user);
  return db.query<{ id: number; name: string; email: string; consentedAt: Date }>(
    `SELECT id, name, email, consented_at AS "consentedAt" FROM registrations WHERE campaign_id = $1 ORDER BY id DESC LIMIT 100`,
    [campaignId],
  );
}
