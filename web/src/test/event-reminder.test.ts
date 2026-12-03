import { describe, expect, it } from "vitest";
import {
  calendarReminder,
  escapeICS,
  foldICS,
  nextOccurrence,
  validateReminder,
  type Reminder,
} from "@/lib/event-reminder";
const settings: Reminder = {
  weekday: 1,
  time: "09:00",
  timezone: "America/New_York",
  uid: "stable-test@example.com",
};
describe("Weekly calendar reminders", () => {
  it("finds the next chosen local occurrence rather than a past reminder", () => {
    expect(nextOccurrence(settings, "2026-12-03T17:00:00Z").toString()).toBe(
      "2026-12-07T09:00:00-05:00[America/New_York]",
    );
    expect(nextOccurrence(settings, "2026-12-07T14:01:00Z").day).toBe(14);
  });
  it("rejects invalid weekday, time and IANA time zones", () => {
    expect(validateReminder({ ...settings, weekday: 8 }).weekday).toBeDefined();
    expect(validateReminder({ ...settings, time: "25:10" }).time).toBeDefined();
    expect(validateReminder({ ...settings, timezone: "Mars/Olympus" }).timezone).toBeDefined();
    expect(validateReminder({ ...settings, timezone: "UTC" })).toEqual({});
  });
  it("skips nonexistent spring-forward time and chooses earlier repeated fall time", () => {
    const spring = nextOccurrence(
      { ...settings, weekday: 7, time: "02:30" },
      "2027-03-13T12:00:00Z",
    );
    expect(spring.toPlainDate().toString()).toBe("2027-03-21");
    expect(spring.hour).toBe(2);
    const fall = nextOccurrence({ ...settings, weekday: 7, time: "01:30" }, "2026-10-31T12:00:00Z");
    expect(fall.toString()).toBe("2026-11-01T01:30:00-04:00[America/New_York]");
  });
  it("keeps chosen wall time after DST", () => {
    expect(nextOccurrence({ ...settings, weekday: 1 }, "2027-03-14T12:00:00Z").toString()).toBe(
      "2027-03-15T09:00:00-04:00[America/New_York]",
    );
  });
  it("exports weekly recurrence, stable UID, display alarm, timezone transitions and official sources", () => {
    const ics = calendarReminder(settings, "2026-12-03T17:00:00Z");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO\r\n");
    expect(ics).toContain("UID:stable-test@example.com");
    expect(ics).toContain("DTSTART;TZID=America/New_York:20261207T090000");
    expect(ics).toContain("BEGIN:VTIMEZONE");
    expect(ics).toContain("BEGIN:DAYLIGHT");
    expect(ics).toContain("TZOFFSETFROM:-0500");
    expect(ics).toContain("ACTION:DISPLAY");
    expect(ics).toContain("TRIGGER:-PT10M");
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("https://lovable.dev/community-events");
    expect(unfolded).toContain("https://grytrunclub.com/calendar");
    expect(ics).not.toMatch(/(?<!\r)\n/);
  });
  it("escapes delimiters/newlines and folds UTF-8 at 75 octets without corrupting characters", () => {
    expect(escapeICS("a,b;c\\d\nnext")).toBe("a\\,b\\;c\\\\d\\nnext");
    const line = "DESCRIPTION:" + "é".repeat(80);
    const folded = foldICS(line);
    for (const part of folded.split("\r\n"))
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});
