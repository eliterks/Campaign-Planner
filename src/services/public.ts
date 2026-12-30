import { z } from "zod";
import type { Db } from "@/db";
import { AppError } from "./errors";
import type { Snapshot } from "./launch";

/** Only launched campaigns are public, and they are served from the launch snapshot. */
export async function getLaunched(db: Db, slug: string): Promise<{ campaignId: number; snapshot: Snapshot } | null> {
  const [row] = await db.query<{ campaignId: number; snapshot: Snapshot }>(
    `SELECT l.campaign_id AS "campaignId", l.snapshot FROM launches l JOIN campaigns c ON c.id = l.campaign_id WHERE c.slug = $1`,
    [slug],
  );
  return row ?? null;
}

export const registrationSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter your name").max(100),
  email: z
    .string().trim().toLowerCase()
    .pipe(z.email("Enter a valid email"))
    .refine((v) => v.endsWith("@example.edu"), "This demo only accepts @example.edu addresses"),
  consent: z.literal(true, "Tick the consent box to register"),
});

export async function register(db: Db, slug: string, input: z.infer<typeof registrationSchema>): Promise<void> {
  const launched = await getLaunched(db, slug);
  if (!launched) throw new AppError(404, "This registration page is not live");
  // Same reply for a repeat sign-up, so the form cannot be used to probe who registered.
  await db.query(
    "INSERT INTO registrations (campaign_id, name, email, consent_text) VALUES ($1, $2, $3, $4) ON CONFLICT (campaign_id, email) DO NOTHING",
    [launched.campaignId, input.name, input.email, launched.snapshot.form.consent.label],
  );
}
