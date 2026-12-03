import { Temporal } from "@js-temporal/polyfill";
export const EVENT_SOURCES = {
  lovable: "https://lovable.dev/community-events",
  gryt: "https://grytrunclub.com/calendar",
  discord: "https://discord.com/invite/lovable-dev",
};
export const WEEKDAYS = [
  { label: "Monday", code: "MO" },
  { label: "Tuesday", code: "TU" },
  { label: "Wednesday", code: "WE" },
  { label: "Thursday", code: "TH" },
  { label: "Friday", code: "FR" },
  { label: "Saturday", code: "SA" },
  { label: "Sunday", code: "SU" },
] as const;
export interface Reminder {
  weekday: number;
  time: string;
  timezone: string;
  uid: string;
}
export function validateReminder(r: Reminder) {
  const errors: Partial<Record<"weekday" | "time" | "timezone", string>> = {};
  if (!Number.isInteger(r.weekday) || r.weekday < 1 || r.weekday > 7)
    errors.weekday = "Choose a weekday.";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) errors.time = "Choose a valid local time.";
  try {
    if (!r.timezone.trim() || /[^A-Za-z0-9_+\-/]/.test(r.timezone)) throw new Error();
    new Intl.DateTimeFormat("en", { timeZone: r.timezone }).format();
  } catch {
    errors.timezone = "Enter a valid IANA time zone, such as America/New_York or UTC.";
  }
  return errors;
}
export function nextOccurrence(r: Reminder, now: string) {
  if (Object.keys(validateReminder(r)).length)
    throw new Error("Check weekday, local time and time zone.");
  const instant = Temporal.Instant.from(now);
  const local = instant.toZonedDateTimeISO(r.timezone);
  let date = local.toPlainDate();
  const time = Temporal.PlainTime.from(r.time);
  for (let n = 0; n < 15; n++) {
    if (date.dayOfWeek === r.weekday) {
      const wall = date.toPlainDateTime(time);
      const candidate = wall.toZonedDateTime(r.timezone, { disambiguation: "compatible" });
      if (
        candidate.toPlainDateTime().equals(wall) &&
        Temporal.Instant.compare(candidate.toInstant(), instant) > 0
      )
        return candidate;
    }
    date = date.add({ days: 1 });
  }
  throw new Error("Could not find the next local occurrence.");
}
export function escapeICS(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}
export function foldICS(line: string) {
  let result = "";
  let part = "";
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += part + "\r\n";
      part = " ";
      bytes = 1;
    }
    part += char;
    bytes += size;
  }
  return result + part;
}
const compact = (plain: Temporal.PlainDateTime) =>
  plain.toString({ smallestUnit: "second" }).replace(/[-:]/g, "");
const utc = (instant: Temporal.Instant) =>
  instant.toString({ smallestUnit: "second" }).replace(/[-:]/g, "");
function offsetICS(ns: number) {
  const mins = Math.round(ns / 60000000000);
  return `${mins < 0 ? "-" : "+"}${String(Math.floor(Math.abs(mins) / 60)).padStart(2, "0")}${String(Math.abs(mins) % 60).padStart(2, "0")}`;
}
// Embed real offset transitions for five years so clients retain the chosen wall time across DST.
function timezoneComponent(zone: string, year: number) {
  const start = Temporal.Instant.from(`${year}-01-01T00:00:00Z`);
  const end = Temporal.Instant.from(`${year + 5}-01-01T00:00:00Z`);
  let previous = start.toZonedDateTimeISO(zone);
  const lines = [
    "BEGIN:VTIMEZONE",
    `TZID:${zone}`,
    `X-LIC-LOCATION:${zone}`,
    "BEGIN:STANDARD",
    `DTSTART:${compact(previous.toPlainDateTime())}`,
    `TZOFFSETFROM:${offsetICS(previous.offsetNanoseconds)}`,
    `TZOFFSETTO:${offsetICS(previous.offsetNanoseconds)}`,
    "END:STANDARD",
  ];
  let cursor = start.add({ hours: 24 });
  while (Temporal.Instant.compare(cursor, end) < 0) {
    const current = cursor.toZonedDateTimeISO(zone);
    if (current.offsetNanoseconds !== previous.offsetNanoseconds) {
      let lo = cursor.subtract({ hours: 24 }).epochMilliseconds;
      let hi = cursor.epochMilliseconds;
      while (hi - lo > 1000) {
        const middle = Math.floor((lo + hi) / 2000) * 1000;
        const offset =
          Temporal.Instant.fromEpochMilliseconds(middle).toZonedDateTimeISO(zone).offsetNanoseconds;
        if (offset === previous.offsetNanoseconds) lo = middle;
        else hi = middle;
      }
      const transition = Temporal.Instant.fromEpochMilliseconds(hi);
      const before = transition.subtract({ seconds: 1 }).toZonedDateTimeISO(zone);
      const wall = before.toPlainDateTime().add({ seconds: 1 });
      const kind = current.offsetNanoseconds > previous.offsetNanoseconds ? "DAYLIGHT" : "STANDARD";
      lines.push(
        `BEGIN:${kind}`,
        `DTSTART:${compact(wall)}`,
        `TZOFFSETFROM:${offsetICS(previous.offsetNanoseconds)}`,
        `TZOFFSETTO:${offsetICS(current.offsetNanoseconds)}`,
        `END:${kind}`,
      );
    }
    previous = current;
    cursor = cursor.add({ hours: 24 });
  }
  lines.push("END:VTIMEZONE");
  return lines;
}
export function calendarReminder(r: Reminder, now: string) {
  const next = nextOccurrence(r, now);
  const weekday = WEEKDAYS[r.weekday - 1];
  if (!weekday) throw new Error("Invalid weekday");
  const description = `A weekly calendar reminder to check the official calendars. Dates and registration live with organizers.\nLovable worldwide builder events: ${EVENT_SOURCES.lovable}\nGRYT runs and community events (not a hackathon feed): ${EVENT_SOURCES.gryt}\nLovable announcements: ${EVENT_SOURCES.discord}\nThis is not a subscribed event feed or email service.`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NoSlop//Weekly Event Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...timezoneComponent(r.timezone, next.year),
    "BEGIN:VEVENT",
    `UID:${escapeICS(r.uid.replace(/[\r\n]/g, ""))}`,
    `DTSTAMP:${utc(Temporal.Instant.from(now))}`,
    `DTSTART;TZID=${r.timezone}:${compact(next.toPlainDateTime())}`,
    `DTEND;TZID=${r.timezone}:${compact(next.toPlainDateTime().add({ minutes: 15 }))}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${weekday.code}`,
    "SUMMARY:Check GRYT & Lovable events",
    `DESCRIPTION:${escapeICS(description)}`,
    "STATUS:CONFIRMED",
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT10M",
    "DESCRIPTION:Check GRYT & Lovable events",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldICS).join("\r\n") + "\r\n";
}
