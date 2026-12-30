import { LoginForm } from "@/components/login-form";
import { DEMO_USERS, demoPassword } from "@/db";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  // Set SHOW_DEMO_ACCOUNTS=false to hide the shortcuts.
  const accounts = process.env.SHOW_DEMO_ACCOUNTS === "false" ? [] : DEMO_USERS.map((u) => ({ ...u, password: demoPassword() }));
  return (
    <main className="login">
      <section className="panel">
        <h1>Campaign Planner</h1>
        <p className="muted">Connected University (a fictional institution)</p>
        <LoginForm accounts={accounts} />
      </section>
    </main>
  );
}
