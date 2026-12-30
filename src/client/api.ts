"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Issue } from "@/domain/types";

export type ApiResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string; issues: Issue[] };

export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    return response.ok ? { ok: true, data } : { ok: false, error: data.error ?? "Request failed", issues: data.issues ?? [] };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again.", issues: [] };
  }
}

/** Runs a change, then reloads server data. `busy` stays true until the page has the new state. */
export function useAction() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function run(method: string, url: string, body?: unknown): Promise<boolean> {
    setSending(true);
    setError(null);
    const result = await api(method, url, body);
    setSending(false);
    if (!result.ok) setError(result.error);
    startTransition(() => router.refresh());
    return result.ok;
  }

  return { run, error, busy: sending || refreshing };
}

export { money } from "./money";
