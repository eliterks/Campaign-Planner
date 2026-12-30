"use client";

import { useState } from "react";
import { useAction } from "@/client/api";
import { AD_SPECS, LANDING_SPEC, type AdSpec } from "@/domain/channels";
import { checkAsset } from "@/domain/checks";
import type { AssetContent, FormContent } from "@/domain/content";
import { countCharacters } from "@/domain/count";
import { assetLabel } from "@/domain/gates";
import type { Asset } from "@/services/campaigns";

export function AssetCard({ asset, locked }: { asset: Asset; locked: boolean }) {
  const { run, error, busy } = useAction();
  const [content, setContent] = useState<AssetContent>(asset.content);
  const dirty = JSON.stringify(content) !== JSON.stringify(asset.content);
  // Instant feedback while typing; the server runs the same rules and has the last word.
  const issues = checkAsset(asset, content);
  const url = `/api/assets/${asset.id}`;
  const label = assetLabel(asset);

  const problems = (field: string) =>
    issues.filter((i) => i.field === field).map((i) => <em key={i.message} className="problem">{i.message}</em>);

  function input(field: string, title: string, value: string, max: number, multiline: boolean | undefined, onChange: (v: string) => void) {
    const length = countCharacters(value, { doubleWidth: asset.channel === "google_search" });
    const props = {
      value, disabled: locked, "aria-invalid": issues.some((i) => i.field === field),
      onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    };
    return (
      <label className="field" key={field}>
        <span>{title} <small className={length > max ? "bad" : "muted"}>{length}/{max}</small></span>
        {multiline ? <textarea rows={value.length > 200 ? 9 : 3} {...props} /> : <input {...props} />}
        {problems(field)}
      </label>
    );
  }

  function specEditor(spec: AdSpec) {
    const values = content as Record<string, string | string[]>;
    return (
      <>
        {Object.entries(spec.fields).map(([key, f]) =>
          input(key, f.label, values[key] as string, f.max, f.multiline, (v) => setContent({ ...values, [key]: v })))}
        {Object.entries(spec.lists).map(([key, list]) => {
          const items = values[key] as string[];
          const update = (next: string[]) => setContent({ ...values, [key]: next });
          return (
            <fieldset key={key}>
              {items.map((item, i) => (
                <div className="list-row" key={i}>
                  {input(`${key}.${i}`, `${list.label} ${i + 1}`, item, list.max, list.multiline, (v) => update(items.map((x, j) => (j === i ? v : x))))}
                  {!locked && items.length > list.min && (
                    <button type="button" className="link" aria-label={`Remove ${list.label} ${i + 1}`} onClick={() => update(items.filter((_, j) => j !== i))}>Remove</button>
                  )}
                </div>
              ))}
              {problems(key)}
              {!locked && items.length < list.maxItems && (
                <button type="button" className="link" onClick={() => update([...items, ""])}>Add {list.label.toLowerCase()}</button>
              )}
            </fieldset>
          );
        })}
      </>
    );
  }

  function formEditor() {
    const form = content as FormContent;
    return (
      <>
        {input("title", "Form title", form.title, 80, false, (title) => setContent({ ...form, title }))}
        {input("submitLabel", "Button label", form.submitLabel, 30, false, (submitLabel) => setContent({ ...form, submitLabel }))}
        <p className="muted">Fields: full name and email (both required).</p>
        <label className="check">
          <input type="checkbox" checked={form.consent.enabled} disabled={locked}
            onChange={(e) => setContent({ ...form, consent: { ...form.consent, enabled: e.target.checked } })} />
          Include the email-consent checkbox (unticked for visitors)
        </label>
        {form.consent.enabled && input("consent", "Consent label", form.consent.label, 200, true, (l) => setContent({ ...form, consent: { ...form.consent, label: l } }))}
        {!form.consent.enabled && problems("consent")}
      </>
    );
  }

  const state = asset.approved && !dirty ? "approved" : issues.length ? "blocked" : "review";

  return (
    <li className={`card asset ${state}`} aria-label={label}>
      <header>
        <h3>{label}</h3>
        <span className={`badge ${state}`}>{{ approved: "Approved", blocked: "Needs fixes", review: "To review" }[state]}</span>
      </header>
      <small className="muted">Source: {asset.generator}</small>
      {asset.type === "form" ? formEditor() : specEditor(asset.type === "landing" ? LANDING_SPEC : AD_SPECS[asset.channel as keyof typeof AD_SPECS])}
      {error && <p className="alert" role="alert">{error}</p>}
      {!locked && (
        <div className="actions">
          {dirty ? (
            <>
              <button disabled={busy} onClick={() => run("PATCH", url, { version: asset.version, content })}>Save changes</button>
              <button className="secondary" disabled={busy} onClick={() => setContent(asset.content)}>Discard</button>
            </>
          ) : (
            <>
              <button disabled={busy || asset.approved || issues.length > 0} onClick={() => run("POST", `${url}/approve`, { version: asset.version })}>
                {asset.approved ? "Approved" : "Approve"}
              </button>
              <button className="secondary" disabled={busy} onClick={() => run("POST", `${url}/regenerate`, { version: asset.version })}>Regenerate</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
