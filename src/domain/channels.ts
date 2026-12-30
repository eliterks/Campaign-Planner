import type { Channel } from "./types";

type FieldSpec = { label: string; max: number; multiline?: boolean };
type ListSpec = FieldSpec & { min: number; maxItems: number };

export type AdSpec = { fields: Record<string, FieldSpec>; lists: Record<string, ListSpec> };

export const CHANNEL_LABELS: Record<Channel, string> = {
  google_search: "Google Search",
  meta: "Meta",
  linkedin: "LinkedIn",
  retargeting: "Retargeting",
  email: "Email",
  organic: "Organic social",
};

/**
 * Planning estimates in US cents, not promises. Google and Meta follow 2026
 * education cost-per-lead benchmarks; the other four are assumptions (see README).
 */
export const COST_PER_REGISTRATION_CENTS: Record<Channel, number> = {
  google_search: 7800,
  meta: 3200,
  linkedin: 12000,
  retargeting: 4500,
  email: 1500,
  organic: 2500,
};

/** Audiences that run out: more money does not keep buying registrations. */
export const CHANNEL_CEILING_CENTS: Partial<Record<Channel, number>> = {
  retargeting: 60_000,
  email: 30_000,
  organic: 20_000,
};

const socialAd: AdSpec = {
  fields: { primaryText: { label: "Primary text", max: 125, multiline: true }, headline: { label: "Headline", max: 40 } },
  lists: {},
};

/** One place for every channel's character limits. */
export const AD_SPECS: Record<Channel, AdSpec> = {
  google_search: {
    fields: {},
    lists: {
      headlines: { label: "Headline", max: 30, min: 3, maxItems: 15 },
      descriptions: { label: "Description", max: 90, min: 2, maxItems: 4, multiline: true },
    },
  },
  meta: socialAd,
  retargeting: socialAd,
  linkedin: {
    fields: { introText: { label: "Intro text", max: 150, multiline: true }, headline: { label: "Headline", max: 70 } },
    lists: {},
  },
  email: {
    fields: {
      subject: { label: "Subject", max: 60 },
      preview: { label: "Preview text", max: 90 },
      body: { label: "Body", max: 1200, multiline: true },
    },
    lists: {},
  },
  organic: { fields: { body: { label: "Post", max: 280, multiline: true } }, lists: {} },
};

export const LANDING_SPEC: AdSpec = {
  fields: {
    headline: { label: "Headline", max: 80 },
    subheadline: { label: "Subheadline", max: 160 },
    body: { label: "Body", max: 800, multiline: true },
    ctaLabel: { label: "Button label", max: 30 },
  },
  lists: { bullets: { label: "Bullet", max: 100, min: 1, maxItems: 5 } },
};
