import { CHANNEL_LABELS } from "./channels";
import type { AssetType, Channel } from "./types";

type GateAsset = { type: AssetType; channel: Channel | ""; approved: boolean; issues: unknown[] };

export function assetLabel({ type, channel }: { type: AssetType; channel: Channel | "" }): string {
  if (type === "landing") return "Landing page";
  if (type === "form") return "Registration form";
  if (channel === "email") return "Email message";
  if (channel === "organic") return "Organic social post";
  return `${CHANNEL_LABELS[channel as Channel]} ad`;
}

/** Gate 2. An empty list means the campaign may launch. */
export function launchBlockers(campaign: { status: string }, selected: { channel: Channel }[], assets: GateAsset[], eventInFuture: boolean): string[] {
  if (campaign.status === "launched") return ["This campaign has already launched"];
  if (campaign.status !== "drafting") return ["The plan is not approved"];
  const blockers: string[] = [];
  if (!eventInFuture) blockers.push("The event date has passed");
  const required = [
    ...selected.map((o) => ({ type: "ad" as const, channel: o.channel })),
    { type: "landing" as const, channel: "" as const },
    { type: "form" as const, channel: "" as const },
  ];
  for (const need of required) {
    const asset = assets.find((a) => a.type === need.type && a.channel === need.channel);
    if (!asset) blockers.push(`${assetLabel(need)} is missing`);
    else if (asset.issues.length) blockers.push(`${assetLabel(need)} fails a check`);
    else if (!asset.approved) blockers.push(`${assetLabel(need)} is not approved`);
  }
  return blockers;
}
