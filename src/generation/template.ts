import { AD_SPECS, LANDING_SPEC } from "@/domain/channels";
import type { AssetContent } from "@/domain/content";
import { countCharacters } from "@/domain/count";
import { formatEventDate } from "@/domain/time";
import { AUDIENCES, EVENT_TYPES, INSTITUTION, type Channel } from "@/domain/types";
import type { GenerateRequest, TextGenerator } from "./types";

/**
 * Offline and deterministic. Each field has several phrasings; only those that
 * fit the limit are used, so long program names never get cut mid-word.
 * `variant` rotates through them, which is what Regenerate changes.
 */
export const templateGenerator: TextGenerator = {
  async generate(request) {
    return { content: build(request), generator: "template" };
  },
};

function build({ type, channel, brief, variant }: GenerateRequest): AssetContent {
  const { program, title } = brief;
  const event = EVENT_TYPES[brief.eventType];
  const lower = event.toLowerCase();
  const day = formatEventDate(brief, "short");
  const when = formatEventDate(brief, "long");
  const audience = AUDIENCES[brief.audienceType].toLowerCase();

  const usable = (options: string[], max: number) => {
    const fits = options.filter((o) => countCharacters(o, { doubleWidth: true }) <= max);
    return fits.length ? fits : [options[options.length - 1]];
  };
  const pick = (options: string[], max: number) => {
    const fits = usable(options, max);
    return fits[variant % fits.length];
  };
  const several = (options: string[], max: number, count: number) => {
    const fits = usable(options, max);
    return Array.from({ length: Math.min(count, fits.length) }, (_, i) => fits[(variant + i) % fits.length]);
  };

  if (type === "form") {
    return {
      title: pick([`Register for the ${program} ${event}`, `Register: ${program}`, `Save your seat`], 80),
      submitLabel: pick(["Register", "Save my seat", "Sign me up"], 30),
      consent: { enabled: true, label: `I agree to receive email from ${INSTITUTION} about this ${lower} and related programs.` },
    };
  }

  if (type === "landing") {
    const max = (key: string) => (LANDING_SPEC.fields[key] ?? LANDING_SPEC.lists[key]).max;
    return {
      headline: pick([title, `${program} ${event}`, `Join our ${lower}`], max("headline")),
      subheadline: pick([`${when}. Hosted by ${INSTITUTION}.`, when], max("subheadline")),
      body: pick([
        `Learn about the ${program} at ${INSTITUTION}. This ${lower} is for ${audience}: hear how the program works and bring your questions.`,
        `Thinking about the ${program}? Join our ${lower} to see what you would study, how classes run and how to apply.`,
        `Get a clear picture of the ${program} before you decide. Our team will walk through the program and answer questions.`,
      ], max("body")),
      bullets: several(["Program structure and schedule", "Admission requirements and deadlines", "Questions and answers with our team", "Tuition and financial aid overview"], max("bullets"), 3),
      ctaLabel: pick(["Register now", "Save my seat", "Join the session"], max("ctaLabel")),
    };
  }

  const target = channel as Channel;
  const spec = AD_SPECS[target];
  const max = (key: string) => (spec.fields[key] ?? spec.lists[key]).max;

  switch (target) {
    case "google_search":
      return {
        headlines: several(
          [`${program} ${event}`, `Explore the ${program}`, `${event}: ${program}`, program, INSTITUTION, `Join us on ${day}`, "Save your seat today", "Meet our admissions team", `Register for our ${lower}`],
          max("headlines"), 5,
        ).map((h) => h.replaceAll("!", "")),
        descriptions: several(
          [
            `Join our ${lower} on ${day} and learn how the ${program} works.`,
            `Ask ${INSTITUTION} about the ${program}. Register for ${day}.`,
            `See the curriculum, schedule and how to apply. Register for our ${lower}.`,
            `Get your questions answered by our team. Save your seat for ${day}.`,
          ],
          max("descriptions"), 3,
        ),
      };
    case "meta":
    case "retargeting": {
      const again = target === "retargeting";
      return {
        primaryText: pick(
          again
            ? [`Still thinking about the ${program}? Join our ${lower} on ${day} and bring your questions.`, `You looked at the ${program}. Get answers at our ${lower} on ${day}.`, `Still deciding? Join our ${lower} on ${day}.`]
            : [`Curious about the ${program}? Join our ${lower} on ${day} and ask our team anything.`, `Your next step could start here: a ${program} ${lower} on ${day}.`, `Join our ${lower} on ${day}.`],
          max("primaryText"),
        ),
        headline: pick([`${program} ${event}`, `${event} on ${day}`, "Save your seat"], max("headline")),
      };
    }
    case "linkedin":
      return {
        introText: pick([
          `Weighing your next career step? Join our ${program} ${lower} on ${day} to see how the program fits around work.`,
          `For working professionals: learn how the ${program} is structured at our ${lower} on ${day}.`,
          `Join our ${lower} on ${day} and ask questions about the program.`,
        ], max("introText")),
        headline: pick([`${program} ${event} at ${INSTITUTION}`, `${program} ${event}`, `${event} on ${day}`], max("headline")),
      };
    case "email":
      return {
        subject: pick([`${program} ${lower} on ${day}`, `You are invited: ${program} ${event}`, `Join us on ${day}`], max("subject")),
        preview: pick([`Hear how the ${program} works and ask your questions.`, "Save your seat and bring your questions."], max("preview")),
        body: pick([
          `Hello,\n\nYou asked about programs at ${INSTITUTION}, so we would like to invite you to our ${program} ${lower} on ${when}.\n\nWe will cover the curriculum, the schedule and how to apply.\n\nSave your seat using the registration page.\n\nThe ${INSTITUTION} admissions team`,
          `Hello,\n\nJoin us on ${when} for "${title}". Bring your questions about the ${program}; our team will answer them live.\n\nRegister on the event page.\n\n${INSTITUTION}`,
        ], max("body")),
      };
    case "organic":
      return {
        body: pick([
          `${title}: ${day}. Learn about the ${program} at ${INSTITUTION} and ask our team your questions. Register through the link in this post.`,
          `Mark ${day}. We are hosting a ${program} ${lower}. Everyone considering the program is welcome.`,
          `Join our ${lower} on ${day}.`,
        ], max("body")),
      };
  }
}
