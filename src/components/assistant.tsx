"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api, money } from "@/client/api";
import { AD_SPECS, CHANNEL_LABELS, LANDING_SPEC } from "@/domain/channels";
import type { FormContent } from "@/domain/content";
import { assetLabel } from "@/domain/gates";
import { parseQuickBrief } from "@/domain/quickbrief";
import { estimateRegistrations } from "@/domain/recommend";
import { formatEventDate } from "@/domain/time";
import { AUDIENCES, type Brief, type Channel } from "@/domain/types";
import type { CampaignDetail } from "@/services/campaigns";

/** Field order comes from the spec, because the database does not keep it. */
function previewText({ type, channel, content }: CampaignDetail["assets"][number]): string {
  if (type === "form") {
    const form = content as FormContent;
    return [form.title, form.consent.label, form.submitLabel].join("\n");
  }
  const spec = type === "landing" ? LANDING_SPEC : AD_SPECS[channel as Channel];
  const values = content as Record<string, string | string[]>;
  return [...Object.keys(spec.fields), ...Object.keys(spec.lists)].flatMap((key) => values[key]).join("\n");
}

type Pending = { label: string; run: () => Promise<void> };
type Message = { from: "you" | "planner"; text: string };

const HELLO = "Tell me about the event, for example: Plan a webinar for the Online MBA on Jan 14 with $4,000.";

/**
 * A rule-based chat over the same API the planner uses, so every role check and
 * gate applies. Nothing is approved or launched without a press of Confirm.
 */
export function Assistant() {
  const [messages, setMessages] = useState<Message[]>([{ from: "planner", text: HELLO }]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [campaignId, setCampaignId] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const draft = useRef<Partial<Brief>>({});

  const say = (reply: string, from: Message["from"] = "planner") => setMessages((m) => [...m, { from, text: reply }]);

  async function load(id: number): Promise<CampaignDetail | null> {
    const result = await api<CampaignDetail>("GET", `/api/campaigns/${id}`);
    if (!result.ok) say(result.error);
    return result.ok ? result.data : null;
  }

  /** Looks at the campaign's real state and proposes the next step. */
  async function next(id: number) {
    const detail = await load(id);
    if (!detail) return;
    const { campaign, options, assets, summary } = detail;
    if (campaign.status === "planning") {
      const lines = options.filter((o) => o.selected).map((o) =>
        `${CHANNEL_LABELS[o.channel]}: ${money(o.budgetCents)}, about ${estimateRegistrations(o.budgetCents, o.costPerRegistrationCents)} registrations`);
      say(`Recommended plan:\n${lines.join("\n")}\nTotal ${summary.registrations} against a goal of ${campaign.registrationGoal}. To change budgets, open the campaign.`);
      setPending({
        label: "Approve this plan",
        run: async () => {
          const result = await api("POST", `/api/campaigns/${id}/approve-plan`, { version: campaign.version });
          if (!result.ok) return say(result.error);
          say("Plan approved and drafts written.");
          await next(id);
        },
      });
      return;
    }
    if (campaign.status === "launched") {
      say(`Launched. Registration page: /c/${campaign.slug}`);
      return;
    }
    const asset = assets.find((a) => !a.approved);
    if (asset) {
      const preview = previewText(asset);
      say(`${assetLabel(asset)}:\n${preview}`);
      if (asset.issues.length) {
        say(`This cannot be approved yet: ${asset.issues.map((i) => i.message).join("; ")}. Fix it on the campaign page, then type "continue".`);
        return;
      }
      setPending({
        label: `Approve: ${assetLabel(asset)}`,
        run: async () => {
          const result = await api("POST", `/api/assets/${asset.id}/approve`, { version: asset.version });
          if (!result.ok) return say(result.error);
          await next(id);
        },
      });
      return;
    }
    say("Every draft is approved. Launching is simulated and makes the campaign read-only.");
    setPending({
      label: "Launch campaigns",
      run: async () => {
        const result = await api("POST", `/api/campaigns/${id}/launch`, { confirm: true, seen: assets.map((a) => ({ id: a.id, version: a.version })) });
        if (!result.ok) return say(result.error);
        await next(id);
      },
    });
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const sentence = text.trim();
    if (!sentence) return;
    setText("");
    say(sentence, "you");
    setPending(null);
    setBusy(true);

    if (campaignId) {
      if (/^continue/i.test(sentence)) await next(campaignId);
      else say('Type "continue" to see the next step, or press Start over for a new event.');
    } else {
      const found = Object.fromEntries(Object.entries(parseQuickBrief(sentence)).filter(([, v]) => v !== undefined));
      // A bare number answers the goal question.
      if (/^\d+$/.test(sentence)) found.registrationGoal = Number(sentence);
      draft.current = { ...draft.current, ...found };
      propose();
    }
    setBusy(false);
  }

  function propose() {
    const d = draft.current;
    const missing = [
      !d.eventType && "the event type (webinar, open house, info session or workshop)",
      !d.program && 'the program (for example "for the Online MBA")',
      !d.eventLocal && 'the date (for example "on Jan 14")',
      !d.budgetCents && 'the budget (for example "with $4,000")',
      !d.registrationGoal && "the registration goal (just type a number)",
    ].filter(Boolean);
    if (missing.length) return say(`I still need ${missing[0]}.`);

    const brief: Brief = { timeZone: "America/New_York", audienceType: "graduate", audienceNotes: "", ...d } as Brief;
    say(
      `${brief.title}\n${formatEventDate(brief)}\nAudience: ${AUDIENCES[brief.audienceType]}\nGoal ${brief.registrationGoal}, budget ${money(brief.budgetCents)}\n` +
        "I assumed 6:00 PM Eastern. You can change any detail on the campaign page.",
    );
    setPending({
      label: "Create this campaign",
      run: async () => {
        const result = await api<{ id: number }>("POST", "/api/campaigns", brief);
        if (!result.ok) return say(result.error);
        setCampaignId(result.data.id);
        await next(result.data.id);
      },
    });
  }

  async function confirm() {
    const action = pending!;
    setPending(null);
    say(`Confirm: ${action.label}`, "you");
    setBusy(true);
    await action.run();
    setBusy(false);
  }

  return (
    <section className="panel chat">
      <h1>Assistant</h1>
      <ol aria-live="polite">
        {messages.map((m, i) => <li key={i} className={m.from}>{m.text}</li>)}
      </ol>
      {pending && (
        <div className="actions">
          <button onClick={confirm} disabled={busy}>Confirm: {pending.label}</button>
          <button className="secondary" onClick={() => { setPending(null); say('Not done. Type "continue" when you are ready.'); }}>Not yet</button>
        </div>
      )}
      <form onSubmit={send} className="chat-input">
        <input aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} placeholder="Plan a webinar for…" />
        <button disabled={busy}>{busy ? "…" : "Send"}</button>
      </form>
      <div className="actions">
        {campaignId && <Link href={`/campaigns/${campaignId}`}>Open the campaign page</Link>}
        <button className="link" onClick={() => { draft.current = {}; setCampaignId(null); setPending(null); setMessages([{ from: "planner", text: HELLO }]); }}>Start over</button>
      </div>
    </section>
  );
}
