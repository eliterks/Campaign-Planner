"use client";

import { useState } from "react";
import { money, useAction } from "@/client/api";
import { CHANNEL_CEILING_CENTS, CHANNEL_LABELS } from "@/domain/channels";
import { estimateRegistrations, summarisePlan } from "@/domain/recommend";
import type { Campaign, Option } from "@/services/campaigns";

export function PlanPanel({ campaign, options }: { campaign: Campaign; options: Option[] }) {
  const { run, error, busy } = useAction();
  // Unsaved budget text, keyed by option id.
  const [typed, setTyped] = useState<Record<number, string>>({});
  const locked = campaign.status === "launched";

  const current = options.map((o) => (o.id in typed ? { ...o, budgetCents: Math.max(0, Math.round(Number(typed[o.id]) || 0)) * 100 } : o));
  const summary = summarisePlan(current, campaign);
  const dirty = Object.keys(typed).length > 0;
  const nothingChosen = !current.some((o) => o.selected);
  const url = (id: number) => `/api/campaigns/${campaign.id}/options/${id}`;

  async function saveBudget(option: Option) {
    const cents = current.find((o) => o.id === option.id)!.budgetCents;
    if (cents !== option.budgetCents && !(await run("PATCH", url(option.id), { version: campaign.version, budgetCents: cents }))) return;
    setTyped((all) => Object.fromEntries(Object.entries(all).filter(([id]) => Number(id) !== option.id)));
  }

  return (
    <section className="panel" aria-labelledby="plan-title">
      <h2 id="plan-title">Channel plan</h2>
      <p className="muted">Estimates are budget ÷ cost per registration. They are planning assumptions, not forecasts.</p>

      <div className="totals" role="status">
        <div>
          <span>Selected spend</span>
          <strong className={summary.overBudget ? "bad" : ""}>{money(summary.spendCents)}</strong>
          <small>of {money(campaign.budgetCents)} paid budget</small>
        </div>
        <div>
          <span>Estimated registrations</span>
          <strong className={summary.shortfall ? "warn" : "good"}>{summary.registrations}</strong>
          <small>of {campaign.registrationGoal} goal</small>
          <progress max={campaign.registrationGoal} value={Math.min(summary.registrations, campaign.registrationGoal)} />
        </div>
      </div>
      {summary.overBudget && <p className="alert">Over budget by {money(summary.spendCents - campaign.budgetCents)}. Lower a channel before approving.</p>}
      {summary.shortfall > 0 && !summary.overBudget && (
        <p className="notice">
          {summary.shortfall} short of the goal.
          {summary.closeGap && ` About ${money(summary.closeGap.extraCents)} more on ${CHANNEL_LABELS[summary.closeGap.channel]} would close the gap.`}
          {" "}You can still approve.
        </p>
      )}

      <ul className="cards">
        {current.map((option, i) => {
          const saved = options[i];
          const ceiling = CHANNEL_CEILING_CENTS[option.channel];
          return (
            <li key={option.id} className={option.selected ? "card" : "card off"}>
              <label className="card-title">
                <input
                  type="checkbox" checked={option.selected} disabled={locked || busy}
                  onChange={(e) => run("PATCH", url(option.id), { version: campaign.version, selected: e.target.checked })}
                />
                {CHANNEL_LABELS[option.channel]}
              </label>
              <p><b>Audience:</b> {option.audience}</p>
              <p><b>Why:</b> {option.reason}</p>
              <div className="card-money">
                <label className="field">
                  <span>Budget (USD)</span>
                  <input
                    type="number" min={0} step={50} disabled={locked}
                    value={typed[option.id] ?? String(saved.budgetCents / 100)}
                    onChange={(e) => setTyped({ ...typed, [option.id]: e.target.value })}
                    onBlur={() => option.id in typed && saveBudget(saved)}
                    onKeyDown={(e) => e.key === "Enter" && saveBudget(saved)}
                  />
                </label>
                <div>
                  <strong>{estimateRegistrations(option.budgetCents, option.costPerRegistrationCents)}</strong>
                  <small>est. at {money(option.costPerRegistrationCents)} each</small>
                </div>
              </div>
              {ceiling && option.budgetCents > ceiling && (
                <p className="problem">Above {money(ceiling)} this audience tends to run out, so the estimate is optimistic.</p>
              )}
            </li>
          );
        })}
      </ul>

      {error && <p className="alert" role="alert">{error}</p>}
      {campaign.status === "planning" && (
        <button
          disabled={busy || dirty || nothingChosen || summary.overBudget}
          onClick={() => run("POST", `/api/campaigns/${campaign.id}/approve-plan`, { version: campaign.version })}
        >
          {busy ? "Working…" : "Approve plan and write drafts"}
        </button>
      )}
      {campaign.status === "drafting" && <p className="good">Plan approved. Changing it removes draft approvals.</p>}
    </section>
  );
}
