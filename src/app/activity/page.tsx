import { LiveAuditTable } from "@/components/live-audit-table";
import { plannerPage } from "@/components/page-user";
import { auditLiveQuery, getRealtimeServer, isRealtimeConfigured } from "@/realtime/server";
import { listAudit } from "@/services/audit";

export default function Activity() {
  return plannerPage(async (_user, db) => {
    const rows = await listAudit(db);
    // JSON round-trip normalizes Date objects so SSR initialData matches Realtime wire format.
    const initialData = JSON.parse(JSON.stringify(rows));
    const sealedQuery = isRealtimeConfigured()
      ? await getRealtimeServer().seal({ query: auditLiveQuery() })
      : null;
    const realtimeUrl = isRealtimeConfigured() ? (process.env.NEON_REALTIME_URL ?? null) : null;

    return (
      <section className="panel">
        <h1>Activity</h1>
        <p className="muted">The latest 200 events across all campaigns, newest first.</p>
        <LiveAuditTable initialData={initialData} sealedQuery={sealedQuery} realtimeUrl={realtimeUrl} />
      </section>
    );
  });
}
