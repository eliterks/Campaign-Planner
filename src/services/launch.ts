import type { Db } from "@/db";
import { CHANNEL_LABELS } from "@/domain/channels";
import type { FormContent, LandingContent } from "@/domain/content";
import { assetLabel, launchBlockers } from "@/domain/gates";
import { daysUntil, formatEventDate } from "@/domain/time";
import type { User } from "@/domain/types";
import { writeAudit } from "./audit";
import { findAssets, findCampaign, findOptions } from "./campaigns";
import { AppError } from "./errors";
import { assertMarketing } from "./roles";

export type Snapshot = {
  title: string;
  program: string;
  when: string;
  landing: LandingContent;
  form: FormContent;
  live: { label: string; budgetCents: number | null }[];
};

/**
 * `seen` lists the asset versions shown in the confirmation dialog, so nothing
 * goes live that the user did not look at.
 */
export async function launchCampaign(db: Db, user: User, id: number, input: { confirm: boolean; seen: { id: number; version: number }[] }): Promise<Snapshot> {
  assertMarketing(user);
  if (!input.confirm) throw new AppError(422, "Confirm the launch");
  return db.transaction(async (tx) => {
    const campaign = await findCampaign(tx, id, true);
    const selected = (await findOptions(tx, id)).filter((o) => o.selected);
    const assets = await findAssets(tx, id);
    const blockers = launchBlockers(campaign, selected, assets, daysUntil(campaign) > 0);
    const changed = assets.length !== input.seen.length || assets.some((a) => !input.seen.some((s) => s.id === a.id && s.version === a.version));
    if (!blockers.length && changed) blockers.push("Drafts changed since you opened the confirmation. Reload and review them.");
    if (blockers.length) {
      throw new AppError(409, `Cannot launch: ${blockers.join("; ")}`, undefined, {
        action: "campaign.launch_blocked", entity: "campaign", entityId: id, campaignId: id, details: { blockers },
      });
    }

    const snapshot: Snapshot = {
      title: campaign.title,
      program: campaign.program,
      when: formatEventDate(campaign),
      landing: assets.find((a) => a.type === "landing")!.content as LandingContent,
      form: assets.find((a) => a.type === "form")!.content as FormContent,
      live: assets.map((a) => ({
        label: a.type === "ad" ? `${CHANNEL_LABELS[a.channel as keyof typeof CHANNEL_LABELS]} campaign` : assetLabel(a),
        budgetCents: a.type === "ad" ? selected.find((o) => o.channel === a.channel)!.budgetCents : null,
      })),
    };
    await tx.query("INSERT INTO launches (campaign_id, launched_by, snapshot) VALUES ($1, $2, $3::text::jsonb)", [id, user.id, JSON.stringify(snapshot)]);
    await tx.query("UPDATE campaigns SET status = 'launched', launched_at = now(), version = version + 1 WHERE id = $1", [id]);
    await writeAudit(tx, user.id, { action: "campaign.launched", entity: "campaign", entityId: id, campaignId: id, details: { live: snapshot.live } });
    return snapshot;
  });
}
