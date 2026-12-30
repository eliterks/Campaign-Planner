/** Converts a wall-clock time in an IANA zone to the instant it refers to. */
export function zonedToDate(local: string, timeZone: string): Date {
  const asUtc = new Date(`${local}:00Z`).getTime();
  // Apply the zone offset twice so a daylight-saving change near the time is handled.
  let instant = asUtc - offsetAt(asUtc, timeZone);
  instant = asUtc - offsetAt(instant, timeZone);
  return new Date(instant);
}

function offsetAt(instant: number, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(instant).map((p) => [p.type, p.value]),
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

export function daysUntil(brief: { eventLocal: string; timeZone: string }, now = new Date()): number {
  return (zonedToDate(brief.eventLocal, brief.timeZone).getTime() - now.getTime()) / 86_400_000;
}

export function formatEventDate(brief: { eventLocal: string; timeZone: string }, style: "short" | "long" = "long"): string {
  const date = zonedToDate(brief.eventLocal, brief.timeZone);
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { month: "short", day: "numeric" }
      : { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" };
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: brief.timeZone }).format(date);
}
