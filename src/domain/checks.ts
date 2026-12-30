import { AD_SPECS, CHANNEL_LABELS, LANDING_SPEC, type AdSpec } from "./channels";
import type { AssetContent, FormContent } from "./content";
import { countCharacters } from "./count";
import type { AssetKind, Issue } from "./types";

const OUTCOME = "(admission|acceptance|enrollment|enrolment|job|employment|hire|salary|raise|promotion|placement|career|scholarship|success|results?|outcomes?)s?";
const PROMISES: RegExp[] = [
  new RegExp(`\\bguarantee(?:d|s|ing)?\\s+(?:(?:a|an|your|you|the)\\s+)?(?:\\w+\\s+)?${OUTCOME}\\b`, "g"),
  new RegExp(`\\b${OUTCOME}\\s+(?:is\\s+|are\\s+)?(?:guaranteed|assured)\\b`, "g"),
  new RegExp(`\\b(?:assured|certain)\\s+${OUTCOME}\\b`, "g"),
  /\bguaranteed to (?:get|be|land|earn|succeed|pass)\b/g,
  /\byou(?:'ll| will)\s+(?:(?:definitely|surely|certainly)\s+)?(?:get (?:in|admitted|accepted|hired|promoted|a job|a raise)|be (?:admitted|accepted|hired|promoted)|land a job|earn (?:more|\$))/g,
  /\b100% (?:admission|acceptance|placement|job|employment|success)\b/g,
];
// A negation directly before the phrase (at most one word between) makes it a disclaimer.
const NEGATION = /(?:\b(?:not|no|never|cannot)|n't)\s+(?:(?!only\b)\w+\s+)?$/;

function normalise(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "") // zero-width and other invisible characters
    .replace(/[’‘]/g, "'")
    .replace(/[-_\s]+/g, " ")
    .toLowerCase();
}

/** Returns the first admission or outcome promise in the text, if any. */
export function findPromise(value: string): string | null {
  const clean = normalise(value);
  for (const pattern of PROMISES) {
    for (const match of clean.matchAll(pattern)) {
      if (!NEGATION.test(clean.slice(0, match.index))) return match[0].trim();
    }
  }
  return null;
}

function checkText(field: string, label: string, value: string, max: number, doubleWidth: boolean, limitOwner: string): Issue[] {
  const issues: Issue[] = [];
  const length = countCharacters(value, { doubleWidth });
  if (!value.trim()) issues.push({ field, rule: "required", message: `${label} is empty` });
  if (length > max) issues.push({ field, rule: "length", message: `${label} is ${length} characters; ${limitOwner} allows ${max}` });
  const promise = findPromise(value);
  if (promise) issues.push({ field, rule: "promise", message: `${label} promises an outcome: "${promise}"` });
  return issues;
}

function checkSpec(spec: AdSpec, content: Record<string, unknown>, doubleWidth: boolean, owner: string): Issue[] {
  const issues: Issue[] = [];
  for (const [key, { label, max }] of Object.entries(spec.fields)) {
    issues.push(...checkText(key, label, String(content[key] ?? ""), max, doubleWidth, owner));
  }
  for (const [key, { label, max, min, maxItems }] of Object.entries(spec.lists)) {
    const items = (content[key] ?? []) as string[];
    if (items.length < min || items.length > maxItems) {
      issues.push({ field: key, rule: "required", message: `Needs ${min} to ${maxItems} ${label.toLowerCase()}s` });
    }
    items.forEach((item, i) => issues.push(...checkText(`${key}.${i}`, `${label} ${i + 1}`, item, max, doubleWidth, owner)));
  }
  return issues;
}

function checkForm(form: FormContent): Issue[] {
  const issues = [
    ...checkText("title", "Form title", form.title, 80, false, "the form"),
    ...checkText("submitLabel", "Button label", form.submitLabel, 30, false, "the form"),
  ];
  if (!form.consent.enabled || !/e-?mail/i.test(form.consent.label)) {
    issues.push({ field: "consent", rule: "consent", message: "The form needs an email-consent checkbox whose label mentions email" });
  } else {
    issues.push(...checkText("consent", "Consent label", form.consent.label, 200, false, "the form"));
  }
  return issues;
}

/** Every rule that blocks approval. Pure, so it runs on save, on approve and on launch. */
export function checkAsset({ type, channel }: AssetKind, content: AssetContent): Issue[] {
  if (type === "form") return checkForm(content as FormContent);
  if (type === "landing") return checkSpec(LANDING_SPEC, content, false, "the landing page");
  if (!channel) return [{ field: "channel", rule: "required", message: "Ad has no channel" }];
  const isGoogle = channel === "google_search";
  const issues = checkSpec(AD_SPECS[channel], content, isGoogle, CHANNEL_LABELS[channel]);
  if (isGoogle) {
    ((content as { headlines?: string[] }).headlines ?? []).forEach((headline, i) => {
      if (headline.includes("!")) {
        issues.push({ field: `headlines.${i}`, rule: "format", message: "Google rejects exclamation marks in headlines" });
      }
    });
  }
  return issues;
}
