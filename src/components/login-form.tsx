"use client";

import { useState } from "react";
import { api } from "@/client/api";

export function LoginForm({ accounts }: { accounts: { email: string; name: string; role: string; password: string }[] }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await api("POST", "/api/session", { email, password });
    // Full page load, so nothing rendered for a previous user stays cached.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (result.ok) window.location.assign("/");
    else {
      setError(result.error);
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit}>
        <label className="field"><span>Email</span><input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      {accounts.length > 0 && (
        <div className="demo">
          <p className="muted">Demo accounts (fictional):</p>
          {accounts.map((a) => (
            <button key={a.email} type="button" className="secondary" onClick={() => { setEmail(a.email); setPassword(a.password); }}>
              Use {a.role} account
            </button>
          ))}
        </div>
      )}
    </>
  );
}
