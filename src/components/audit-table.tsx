import { CHANNEL_LABELS } from "@/domain/channels";
import type { Channel } from "@/domain/types";
import type { AuditRow } from "@/services/audit";

const ACTIONS: Record<string, string> = {
  login: "Signed in",
  "login.failed": "Failed sign-in",
  "access.denied": "Refused: no access",
  "campaign.created": "Created campaign",
  "brief.edited": "Edited brief",
  "plan.edited": "Edited plan",
  "plan.approved": "Approved plan",
  "plan.approval_blocked": "Plan approval refused",
  "asset.edited": "Edited draft",
  "asset.regenerated": "Regenerated draft",
  "asset.approved": "Approved draft",
  "asset.approval_blocked": "Draft approval refused",
  "campaign.launched": "Launched campaign",
  "campaign.launch_blocked": "Launch refused",
};

function summary(row: AuditRow): string {
  const d = row.details as Record<string, unknown>;
  const channel = CHANNEL_LABELS[d.channel as Channel] ?? d.channel;
  return [d.type, channel, d.message, d.email, ...((d.blockers as string[]) ?? []), ...((d.issues as string[]) ?? [])]
    .filter(Boolean)
    .join(" · ");
}

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <p className="muted">Nothing has happened yet.</p>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr><th>Time (UTC)</th><th>User</th><th>Action</th><th>Detail</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="nowrap">{new Date(row.at).toISOString().slice(0, 19).replace("T", " ")}</td>
              <td>{row.user ?? "Unknown"}</td>
              <td className="nowrap">{ACTIONS[row.action] ?? row.action}</td>
              <td className="muted">{summary(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
