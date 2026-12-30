"use client";

import { useRef } from "react";
import { money, useAction } from "@/client/api";
import { CHANNEL_LABELS } from "@/domain/channels";
import { assetLabel, launchBlockers } from "@/domain/gates";
import { daysUntil } from "@/domain/time";
import type { Asset, Campaign, Option } from "@/services/campaigns";

export function LaunchPanel({ campaign, options, assets }: { campaign: Campaign; options: Option[]; assets: Asset[] }) {
  const { run, error, busy } = useAction();
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = options.filter((o) => o.selected);
  const blockers = launchBlockers(campaign, selected, assets, daysUntil(campaign) > 0);
  const approved = assets.filter((a) => a.approved).length;

  async function launch() {
    dialog.current?.close();
    await run("POST", `/api/campaigns/${campaign.id}/launch`, { confirm: true, seen: assets.map(({ id, version }) => ({ id, version })) });
  }

  return (
    <section className="panel" aria-labelledby="launch-title">
      <h2 id="launch-title">Launch</h2>
      <p>{approved} of {assets.length} drafts approved.</p>
      {blockers.length > 0 && <ul className="blockers">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
      {error && <p className="alert" role="alert">{error}</p>}
      <button disabled={busy || blockers.length > 0} onClick={() => dialog.current?.showModal()}>Launch campaigns</button>
      <dialog ref={dialog} aria-labelledby="confirm-title">
        <h2 id="confirm-title">Launch these campaigns?</h2>
        <ul>
          {assets.map((a) => (
            <li key={a.id}>
              {a.type === "ad" ? `${CHANNEL_LABELS[a.channel as keyof typeof CHANNEL_LABELS]} campaign` : assetLabel(a)}
              {a.type === "ad" && ` · ${money(selected.find((o) => o.channel === a.channel)?.budgetCents ?? 0)}`}
            </li>
          ))}
        </ul>
        <p className="muted">This is a simulated launch: no ads are bought and no email is sent. After launch the campaign is read-only.</p>
        <div className="actions">
          <button onClick={launch}>Confirm launch</button>
          <button className="secondary" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
    </section>
  );
}
