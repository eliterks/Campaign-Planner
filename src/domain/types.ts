export const CHANNELS = ["google_search", "meta", "linkedin", "retargeting", "email", "organic"] as const;
export type Channel = (typeof CHANNELS)[number];

export const EVENT_TYPES = { webinar: "Webinar", open_house: "Open House", info_session: "Info Session", workshop: "Workshop" } as const;
export type EventType = keyof typeof EVENT_TYPES;

export const AUDIENCES = {
  school_leavers: "High school seniors",
  transfer: "Transfer students",
  graduate: "Graduate applicants",
  professionals: "Working professionals",
} as const;
export type AudienceType = keyof typeof AUDIENCES;

export const TIME_ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Kolkata", "UTC"] as const;

export const INSTITUTION = "Connected University";

export type Brief = {
  eventType: EventType;
  program: string;
  title: string;
  /** Wall-clock time in `timeZone`, e.g. 2027-01-14T18:00 */
  eventLocal: string;
  timeZone: string;
  audienceType: AudienceType;
  audienceNotes: string;
  registrationGoal: number;
  budgetCents: number;
};

export type AssetType = "ad" | "landing" | "form";
export type AssetKind = { type: AssetType; channel: Channel | "" };

export type Issue = { field: string; rule: "length" | "promise" | "consent" | "required" | "format"; message: string };

export type Role = "marketing" | "advisor";
export type User = { id: number; email: string; name: string; role: Role };
