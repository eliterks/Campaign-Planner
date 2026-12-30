import { z } from "zod";
import { zonedToDate } from "./time";
import { AUDIENCES, EVENT_TYPES, TIME_ZONES, type AudienceType, type EventType } from "./types";

export const briefSchema = z
  .strictObject({
    eventType: z.enum(Object.keys(EVENT_TYPES) as [EventType, ...EventType[]]),
    program: z.string().trim().min(2, "Enter the program").max(60),
    title: z.string().trim().min(4, "Enter a title").max(90),
    eventLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time"),
    timeZone: z.enum(TIME_ZONES),
    audienceType: z.enum(Object.keys(AUDIENCES) as [AudienceType, ...AudienceType[]]),
    audienceNotes: z.string().trim().max(200).default(""),
    registrationGoal: z.number().int("Use a whole number").min(1, "Goal must be at least 1").max(100_000),
    budgetCents: z.number().int().min(10_000, "Budget must be at least $100").max(100_000_000, "Budget is limited to $1,000,000"),
  })
  .superRefine((brief, ctx) => {
    const date = new Date(`${brief.eventLocal}:00Z`);
    // Date() silently rolls 31 February into March, so compare the round trip.
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== brief.eventLocal) {
      ctx.addIssue({ code: "custom", path: ["eventLocal"], message: "That date does not exist" });
    } else if (zonedToDate(brief.eventLocal, brief.timeZone).getTime() <= Date.now()) {
      ctx.addIssue({ code: "custom", path: ["eventLocal"], message: "The event must be in the future" });
    }
  });
