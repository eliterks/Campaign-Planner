import { notFound } from "next/navigation";
import { RegisterForm } from "@/components/register-form";
import { getDb } from "@/db";
import { INSTITUTION } from "@/domain/types";
import { getLaunched } from "@/services/public";

export const dynamic = "force-dynamic";

export default async function LandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const launched = await getLaunched(await getDb(), slug);
  if (!launched) notFound();
  const { landing, form, when } = launched.snapshot;
  return (
    <main className="landing">
      <header>
        <p className="eyebrow">{INSTITUTION}</p>
        <h1>{landing.headline}</h1>
        <p className="lead">{landing.subheadline}</p>
      </header>
      <div className="landing-body">
        <section>
          <p><b>{when}</b></p>
          <p>{landing.body}</p>
          <ul>{landing.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          <a className="button" href="#register">{landing.ctaLabel}</a>
        </section>
        <section className="panel" id="register">
          <RegisterForm slug={slug} form={form} />
        </section>
      </div>
      <footer className="muted">A fictional institution, built as a demo.</footer>
    </main>
  );
}
