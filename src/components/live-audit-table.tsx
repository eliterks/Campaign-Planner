"use client";

import { createRealtimeClient, type SealedLiveQuery } from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import { useCallback, useState } from "react";
import { api } from "@/client/api";
import type { AuditRow } from "@/services/audit";
import { AuditTable } from "./audit-table";

type Props = {
  initialData: AuditRow[];
  sealedQuery: SealedLiveQuery<AuditRow> | null;
  realtimeUrl: string | null;
};

function SubscribedAuditTable({ initialData, sealedQuery }: { initialData: AuditRow[]; sealedQuery: SealedLiveQuery<AuditRow> }) {
  const refreshQuery = useCallback(async () => {
    const res = await api<SealedLiveQuery<AuditRow>>("GET", "/api/audit/live");
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }, []);

  const { data, status, error } = useLiveQuery(sealedQuery, { refreshQuery, initialData });
  const rows = data ? [...data] : initialData;

  return (
    <>
      <p className="muted">
        {status === "error"
          ? `Live updates paused: ${error.message}`
          : status === "stale"
            ? "Live updates: reconnecting…"
            : "Live updates: connected"}
      </p>
      <AuditTable rows={rows} />
    </>
  );
}

export function LiveAuditTable({ initialData, sealedQuery, realtimeUrl }: Props) {
  const [client] = useState(() => (realtimeUrl ? createRealtimeClient({ url: realtimeUrl }) : null));

  if (!client || !sealedQuery) {
    return <AuditTable rows={initialData} />;
  }

  return (
    <RealtimeProvider client={client}>
      <SubscribedAuditTable initialData={initialData} sealedQuery={sealedQuery} />
    </RealtimeProvider>
  );
}
