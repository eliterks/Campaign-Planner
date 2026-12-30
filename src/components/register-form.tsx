"use client";

import { useState } from "react";
import { api } from "@/client/api";
import type { FormContent } from "@/domain/content";

export function RegisterForm({ slug, form }: { slug: string; form: FormContent }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await api("POST", `/api/public/${slug}/register`, { name, email, consent });
    setBusy(false);
    if (result.ok) setDone(true);
    else setError(result.error);
  }

  if (done) return <p className="good" role="status">You are registered. This is a demo, so no email will be sent.</p>;

  return (
    <form onSubmit={submit}>
      <h2>{form.title}</h2>
      <label className="field"><span>Full name</span><input required value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Email (@example.edu only in this demo)</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="check"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />{form.consent.label}</label>
      {error && <p className="alert" role="alert">{error}</p>}
      <button disabled={busy}>{form.submitLabel}</button>
    </form>
  );
}
