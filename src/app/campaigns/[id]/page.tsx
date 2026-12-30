import Link from "next/link";
import { notFound } from "next/navigation";
import { money } from "@/client/money";
import { AssetCard } from "@/components/asset-card";
import { AuditTable } from "@/components/audit-table";
import { BriefForm } from "@/components/brief-form";
import { LaunchPanel } from "@/components/launch-panel";
import { plannerPage } from "@/components/page-user";
import { PlanPanel } from "@/components/plan-panel";
import { formatEventDate } from "@/domain/time";
import { AUDIENCES, EVENT_TYPES } from "@/domain/types";
import { listAudit } from "@/services/audit";
import { getCampaign, listRegistrations } from "@/services/campaigns";
import { AppError } from "@/services/errors";
import { getLaunched } from "@/services/public";

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return plannerPage(async (user, db) => {
    if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
    const detail = await getCampaign(db, user, Number(id)).catch((error) => {
      if (error instanceof AppError && error.status === 404) notFound();
      throw error;
    });
    const { campaign, options, assets } = detail;
    const launched = campaign.status === "launched" ? await getLaunched(db, campaign.slug) : null;
    const registrations = launched ? await listRegistrations(db, user, campaign.id) : [];
    const audit = await listAudit(db, campaign.id);
    const step = { planning: 2, drafting: assets.every((a) => a.approved) ? 4 : 3, launched: 5 }[campaign.status];

    return (
      <>
        <h1>{campaign.title}</h1>
        <p className="muted">
          {EVENT_TYPES[campaign.eventType]} · {campaign.program} · {formatEventDate(campaign)} · {AUDIENCES[campaign.audienceType]} ·
          Goal {campaign.registrationGoal} · Budget {money(campaign.budgetCents)}
        </p>
        <ol className="steps">
          {["Brief", "Plan", "Drafts", "Launch"].map((name, i) => (
            <li key={name} className={i + 1 < step ? "done" : i + 1 === step ? "now" : ""} aria-current={i + 1 === step ? "step" : undefined}>{name}</li>
          ))}
        </ol>

        {launched && (
          <section className="panel live">
            <h2>Live now (simulated)</h2>
            <ul>
              {launched.snapshot.live.map((item) => (
                <li key={item.label}>{item.label}{item.budgetCents !== null && ` · ${money(item.budgetCents)}`}</li>
              ))}
            </ul>
            <p><Link className="button" href={`/c/${campaign.slug}`} target="_blank">Open the landing page</Link></p>
            <h3>Registrations ({detail.registrations})</h3>
            {registrations.length === 0 ? (
              <p className="muted">None yet. Open the landing page and register to see one here.</p>
            ) : (
              <ul>{registrations.map((r) => <li key={r.id}>{r.name} · {r.email}</li>)}</ul>
            )}
          </section>
        )}

        {!launched && (
          <details className="panel">
            <summary>Edit brief (redoes recommendations and discards drafts)</summary>
            <BriefForm key={campaign.version} existing={{ id: campaign.id, version: campaign.version, brief: campaign }} />
          </details>
        )}

        <PlanPanel campaign={campaign} options={options} />

        {assets.length > 0 && (
          <section className="panel">
            <h2>Drafts</h2>
            <ul className="cards drafts">
              {assets.map((a) => <AssetCard key={`${a.id}-${a.version}`} asset={a} locked={Boolean(launched)} />)}
            </ul>
          </section>
        )}

        {campaign.status === "drafting" && <LaunchPanel campaign={campaign} options={options} assets={assets} />}

        <section className="panel">
          <h2>Audit log</h2>
          <AuditTable rows={audit} />
        </section>
      </>
    );
  });
}
