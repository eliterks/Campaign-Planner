import Link from "next/link";

export default function NotFound() {
  return (
    <main className="login">
      <section className="panel">
        <h1>Page not found</h1>
        <p>This page does not exist, or the campaign has not launched.</p>
        <Link href="/">Back to the planner</Link>
      </section>
    </main>
  );
}
