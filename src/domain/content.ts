import { z } from "zod";
import { AD_SPECS, LANDING_SPEC, type AdSpec } from "./channels";
import type { AssetKind } from "./types";

/**
 * Structural shape only. Channel limits and wording rules live in checks.ts, so
 * that a too-long draft can be saved and shown with its problems.
 */
const text = z.string().max(5000);

function fromSpec(spec: AdSpec) {
  const shape: Record<string, z.ZodType> = {};
  for (const key of Object.keys(spec.fields)) shape[key] = text;
  for (const key of Object.keys(spec.lists)) shape[key] = z.array(text).max(30);
  return z.strictObject(shape);
}

export const formSchema = z.strictObject({
  title: text,
  submitLabel: text,
  consent: z.strictObject({ enabled: z.boolean(), label: text }),
});

export type FormContent = z.infer<typeof formSchema>;
export type LandingContent = { headline: string; subheadline: string; body: string; ctaLabel: string; bullets: string[] };
export type AdContent = Record<string, string | string[]>;
export type AssetContent = FormContent | LandingContent | AdContent;

export function contentSchema({ type, channel }: AssetKind): z.ZodType<AssetContent> {
  if (type === "form") return formSchema;
  if (type === "landing") return fromSpec(LANDING_SPEC) as z.ZodType<AssetContent>;
  if (!channel) throw new Error("An ad needs a channel");
  return fromSpec(AD_SPECS[channel]) as z.ZodType<AssetContent>;
}
