"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/client/api";
import { parseQuickBrief } from "@/domain/quickbrief";
import { AUDIENCES, EVENT_TYPES, TIME_ZONES, type Brief, type Issue } from "@/domain/types";

type Fields = Record<"eventType" | "program" | "title" | "eventLocal" | "timeZone" | "audienceType" | "audienceNotes" | "goal" | "budget", string>;

const EMPTY: Fields = {
  eventType: "webinar", program: "", title: "", eventLocal: "", timeZone: "America/New_York",
  audienceType: "professionals", audienceNotes: "", goal: "", budget: "",
};

const toFields = (b: Partial<Brief>): Partial<Fields> =>
  Object.fromEntries(
    Object.entries({
      eventType: b.eventType, program: b.program, title: b.title, eventLocal: b.eventLocal, timeZone: b.timeZone,
      audienceType: b.audienceType, audienceNotes: b.audienceNotes,
      goal: b.registrationGoal?.toString(), budget: b.budgetCents ? String(b.budgetCents / 100) : undefined,
    }).filter(([, value]) => value !== undefined),
  );

export function BriefForm({ existing }: { existing?: { id: number; version: number; brief: Brief } }) {
  const router = useRouter();
  const [values, setValues] = useState<Fields>({ ...EMPTY, ...(existing ? toFields(existing.brief) : {}) });
  const [sentence, setSentence] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Fields) => (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value });
  const problem = (field: string) => issues.find((i) => i.field.endsWith(field))?.message;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { goal, budget, ...rest } = values;
    const brief = { ...rest, registrationGoal: Number(goal), budgetCents: Math.round(Number(budget) * 100) };
    const result = existing
      ? await api("PATCH", `/api/campaigns/${existing.id}`, { version: existing.version, brief })
      : await api<{ id: number }>("POST", "/api/campaigns", brief);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setIssues(result.issues);
      return;
    }
    setIssues([]);
    if (existing) router.refresh();
    else router.push(`/campaigns/${(result.data as { id: number }).id}`);
  }

  const field = (key: keyof Fields, label: string, control: React.ReactNode, name: string = key) => (
    <label className="field">
      <span>{label}</span>
      {control}
      {problem(name) && <em className="problem">{problem(name)}</em>}
    </label>
  );

  return (
    <form onSubmit={submit} className="brief">
      {!existing && (
        <div className="quick">
          <label className="field">
            <span>Describe the event to prefill the form (optional)</span>
            <input value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="Plan a webinar for the Online MBA on Jan 14 with $4,000" />
          </label>
          <button type="button" className="secondary" disabled={!sentence.trim()} onClick={() => setValues({ ...values, ...toFields(parseQuickBrief(sentence)) })}>
            Prefill
          </button>
        </div>
      )}
      <div className="grid-2">
        {field("eventType", "Event type", (
          <select value={values.eventType} onChange={set("eventType")}>
            {Object.entries(EVENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        ))}
        {field("program", "Program", <input required value={values.program} onChange={set("program")} placeholder="Online MBA" />)}
        {field("title", "Title", <input required value={values.title} onChange={set("title")} placeholder="Online MBA Webinar" />)}
        {field("audienceType", "Audience", (
          <select value={values.audienceType} onChange={set("audienceType")}>
            {Object.entries(AUDIENCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        ))}
        {field("eventLocal", "Date and time", <input required type="datetime-local" value={values.eventLocal} onChange={set("eventLocal")} />)}
        {field("timeZone", "Time zone", (
          <select value={values.timeZone} onChange={set("timeZone")}>
            {TIME_ZONES.map((z) => <option key={z}>{z}</option>)}
          </select>
        ))}
        {field("goal", "Registration goal", <input required type="number" min={1} step={1} value={values.goal} onChange={set("goal")} placeholder="100" />, "registrationGoal")}
        {field("budget", "Paid budget (USD)", <input required type="number" min={100} step={1} value={values.budget} onChange={set("budget")} placeholder="4000" />, "budgetCents")}
      </div>
      {field("audienceNotes", "Audience notes (optional)", <input value={values.audienceNotes} onChange={set("audienceNotes")} />)}
      {error && <p className="alert" role="alert">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? "Saving…" : existing ? "Save brief and redo recommendations" : "Get recommendations"}</button>
    </form>
  );
}
