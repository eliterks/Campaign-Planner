import type { Db, Queryable } from "@/db";
import { checkAsset } from "@/domain/checks";
import { contentSchema } from "@/domain/content";
import type { User } from "@/domain/types";
import { getGenerator } from "@/generation";
import type { TextGenerator } from "@/generation/types";
import { writeAudit } from "./audit";
import { assertEditable, findAssets, findCampaign, type Asset } from "./campaigns";
import { AppError, type AuditRef } from "./errors";
import { assertMarketing } from "./roles";

async function campaignOf(db: Queryable, assetId: number): Promise<number> {
  const [row] = await db.query<{ campaignId: number }>(`SELECT campaign_id AS "campaignId" FROM assets WHERE id = $1`, [assetId]);
  if (!row) throw new AppError(404, "Asset not found");
  return row.campaignId;
}

/** Locks the campaign, then returns the asset only if the caller saw its current version. */
async function lockAsset(tx: Queryable, assetId: number, version: number): Promise<Asset> {
  const campaign = await findCampaign(tx, await campaignOf(tx, assetId), true);
  assertEditable(campaign);
  if (campaign.status !== "drafting") throw new AppError(409, "Approve the plan first");
  const asset = (await findAssets(tx, campaign.id)).find((a) => a.id === assetId);
  if (!asset) throw new AppError(404, "Asset not found");
  if (asset.version !== version) throw new AppError(409, "This draft changed since you loaded it. Reload and try again.");
  return asset;
}

const ref = (action: string, asset: Asset, details: object = {}): AuditRef => ({
  action, entity: "asset", entityId: asset.id, campaignId: asset.campaignId,
  details: { type: asset.type, channel: asset.channel || undefined, ...details },
});

/** Any change makes a new version, which is what removes an earlier approval. */
async function replaceContent(tx: Queryable, asset: Asset, content: unknown, generator: string) {
  await tx.query("UPDATE assets SET content = $1::text::jsonb, generator = $2, version = version + 1 WHERE id = $3", [
    JSON.stringify(content), generator, asset.id,
  ]);
}

export async function editAsset(db: Db, user: User, assetId: number, version: number, input: unknown): Promise<void> {
  assertMarketing(user);
  await db.transaction(async (tx) => {
    const asset = await lockAsset(tx, assetId, version);
    const content = contentSchema(asset).parse(input);
    await replaceContent(tx, asset, content, "edited");
    await writeAudit(tx, user.id, ref("asset.edited", asset, { before: asset.content, after: content }));
  });
}

export async function regenerateAsset(db: Db, user: User, assetId: number, version: number, generator: TextGenerator = getGenerator()): Promise<void> {
  assertMarketing(user);
  const campaign = await findCampaign(db, await campaignOf(db, assetId));
  assertEditable(campaign);
  const current = (await findAssets(db, campaign.id)).find((a) => a.id === assetId)!;
  const draft = await generator.generate({ type: current.type, channel: current.channel, brief: campaign, variant: version });
  await db.transaction(async (tx) => {
    const asset = await lockAsset(tx, assetId, version);
    await replaceContent(tx, asset, draft.content, draft.generator);
    await writeAudit(tx, user.id, ref("asset.regenerated", asset, { before: asset.content, after: draft.content }));
  });
}

export async function approveAsset(db: Db, user: User, assetId: number, version: number): Promise<void> {
  assertMarketing(user);
  await db.transaction(async (tx) => {
    const asset = await lockAsset(tx, assetId, version);
    const issues = checkAsset(asset, asset.content);
    if (issues.length) {
      throw new AppError(422, "Fix these problems before approving", issues, ref("asset.approval_blocked", asset, { issues: issues.map((i) => i.message) }));
    }
    await tx.query("UPDATE assets SET approved_version = version, approved_by = $1, approved_at = now() WHERE id = $2", [user.id, asset.id]);
    await writeAudit(tx, user.id, ref("asset.approved", asset, { version: asset.version }));
  });
}
