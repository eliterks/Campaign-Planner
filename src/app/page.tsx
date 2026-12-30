import Link from "next/link";
import { money } from "@/client/money";
import { plannerPage } from "@/components/page-user";
import { formatEventDate } from "@/domain/time";
import { listCampaigns } from "@/services/campaigns";

export default function Home() {
  return plannerPage(async (user, db) => {
    const campaigns = await listCampaigns(db, user);
    return (
      <>
        <div className="title-row">
          <h1>Campaigns</h1>
          <Link className="button" href="/campaigns/new">New campaign</Link>
        </div>
        {campaigns.length === 0 ? (
          <section className="panel">
            <p>No campaigns yet. Start with an event brief and the planner will recommend channels.</p>
          </section>
        ) : (
          <ul className="cards">
            {campaigns.map((c) => (
              <li key={c.id} className="card">
                <h3><Link href={`/campaigns/${c.id}`}>{c.title}</Link></h3>
                <p>{formatEventDate(c)}</p>
                <p className="muted">Goal {c.registrationGoal} · Budget {money(c.budgetCents)}</p>
                <span className={`badge ${c.status === "launched" ? "approved" : "review"}`}>
                  {{ planning: "Planning", drafting: "Drafting", launched: "Launched" }[c.status]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  });
}
