import { describe, expect, it } from "vitest";
import { checkAsset, findPromise } from "@/domain/checks";
import { countCharacters } from "@/domain/count";

const google = (headline: string, description = "Join our webinar and ask questions.") => ({
  headlines: [headline, "Online MBA", "Save your seat"],
  descriptions: [description, "See the curriculum and how to apply."],
});
const rules = (content: object) => checkAsset({ type: "ad", channel: "google_search" }, content as never).map((i) => `${i.field}:${i.rule}`);

describe("channel limits", () => {
  it("accepts a 30 character Google headline and blocks 31", () => {
    expect(rules(google("a".repeat(30)))).toEqual([]);
    expect(rules(google("a".repeat(31)))).toEqual(["headlines.0:length"]);
  });

  it("accepts a 90 character Google description and blocks 91", () => {
    expect(rules(google("MBA", "a".repeat(90)))).toEqual([]);
    expect(rules(google("MBA", "a".repeat(91)))).toEqual(["descriptions.0:length"]);
  });

  it("counts what a reader sees: one emoji is one character, or two on Google", () => {
    expect("👩‍🎓".length).toBeGreaterThan(2);
    expect(countCharacters("👩‍🎓")).toBe(1);
    expect(countCharacters("👩‍🎓", { doubleWidth: true })).toBe(2);
    expect(rules(google("経".repeat(15)))).toEqual([]);
    expect(rules(google("経".repeat(16)))).toEqual(["headlines.0:length"]);
  });

  it("blocks an exclamation mark in a Google headline", () => {
    expect(rules(google("Apply now!"))).toEqual(["headlines.0:format"]);
  });
});

describe("admission and outcome promises", () => {
  it.each([
    "Guaranteed admission for every applicant",
    "GUARANTEED   ADMISSION",
    "Guaran​teed admission",
    "Admission guaranteed",
    "Job placement is guaranteed",
    "We guarantee you a job",
    "You will get in",
    "You’ll get a raise",
    "100% placement",
  ])("blocks %j", (text) => expect(findPromise(text)).not.toBeNull());

  it.each([
    "Admission is not guaranteed.",
    "We do not guarantee admission or employment.",
    "We can't guarantee a job.",
    "Admission requirements and deadlines",
    "A money-back guarantee on course books",
    "Ask about career support",
  ])("allows %j", (text) => expect(findPromise(text)).toBeNull());

  it("applies to every asset, not only ads", () => {
    const landing = { headline: "Online MBA", subheadline: "Join us", body: "Guaranteed admission.", ctaLabel: "Register", bullets: ["Schedule"] };
    expect(checkAsset({ type: "landing", channel: "" }, landing).map((i) => i.rule)).toEqual(["promise"]);
  });
});

describe("registration form consent", () => {
  const form = (enabled: boolean, label: string) =>
    checkAsset({ type: "form", channel: "" }, { title: "Register", submitLabel: "Register", consent: { enabled, label } }).map((i) => i.rule);

  it("requires an enabled consent field that mentions email", () => {
    expect(form(true, "I agree to receive email from Connected University.")).toEqual([]);
    expect(form(false, "I agree to receive email from Connected University.")).toEqual(["consent"]);
    expect(form(true, "I agree to the terms.")).toEqual(["consent"]);
  });
});
