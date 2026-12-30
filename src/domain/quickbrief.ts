import type { Brief, EventType } from "./types";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Pulls what it can out of a sentence such as
 * "Plan a webinar for the Online MBA on Jan 14 with $4,000".
 * It only prefills the form; the user checks and submits it.
 */
export function parseQuickBrief(sentence: string, now = new Date()): Partial<Brief> {
  const out: Partial<Brief> = {};
  const types: [RegExp, EventType][] = [[/webinar/i, "webinar"], [/open house/i, "open_house"], [/info(?:rmation)? session/i, "info_session"], [/workshop/i, "workshop"]];
  out.eventType = types.find(([re]) => re.test(sentence))?.[1];

  const program = sentence.match(/\bfor (?:the |our )?(.+?)(?= on | with | in |,|\.|$)/i)?.[1];
  if (program) out.program = program.trim();

  const date = sentence.match(/\bon (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})/i);
  if (date) {
    const month = MONTHS.indexOf(date[1].toLowerCase()) + 1;
    const pad = (n: number) => String(n).padStart(2, "0");
    let year = now.getFullYear();
    if (new Date(year, month - 1, +date[2], 23, 59) < now) year += 1;
    out.eventLocal = `${year}-${pad(month)}-${pad(+date[2])}T18:00`;
  }

  const money = sentence.match(/\$\s?([\d,]+)(k\b)?/i);
  if (money) out.budgetCents = Number(money[1].replaceAll(",", "")) * (money[2] ? 1000 : 1) * 100;

  const goal = sentence.match(/(\d+)\s+(?:registrations|registrants|sign[- ]?ups|attendees)/i);
  if (goal) out.registrationGoal = Number(goal[1]);

  if (/mba|professional|executive/i.test(sentence)) out.audienceType = "professionals";
  if (out.program && out.eventType) {
    const label = { webinar: "Webinar", open_house: "Open House", info_session: "Info Session", workshop: "Workshop" }[out.eventType];
    out.title = `${out.program} ${label}`;
  }
  return out;
}
