import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SESSION_COOKIE, userFromToken } from "@/auth/session";
import { getDb, type Db } from "@/db";
import type { User } from "@/domain/types";
import { writeAudit } from "@/services/audit";
import { Shell } from "./shell";

/** Server-side guard shared by every planner page. */
export async function plannerPage(render: (user: User, db: Db) => Promise<ReactNode>) {
  const db = await getDb();
  const user = await userFromToken(db, (await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) redirect("/login");
  if (user.role !== "marketing") {
    await writeAudit(db, user.id, { action: "access.denied", entity: "planner", details: { role: user.role } });
    return (
      <Shell user={user}>
        <section className="panel narrow">
          <h1>No access to the planner</h1>
          <p>Admissions advisors cannot use the campaign planner. Sign out and use a marketing account to plan campaigns.</p>
        </section>
      </Shell>
    );
  }
  return <Shell user={user}>{await render(user, db)}</Shell>;
}
