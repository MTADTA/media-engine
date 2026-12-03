import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, CalendarDays, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import {
  EVENT_SOURCES,
  WEEKDAYS,
  calendarReminder,
  nextOccurrence,
  validateReminder,
  type Reminder,
} from "@/lib/event-reminder";
import { deliverBlob } from "@/lib/intake/exports";
const title = "Community events & reminders | NoSlop";
const description =
  "Find official GRYT and Lovable community calendars and create a private weekly calendar reminder to check upcoming events.";
export const Route = createFileRoute("/events")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://noslop-marketing.lovable.app/events" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://noslop-marketing.lovable.app/events" }],
  }),
  component: EventsPage,
});
function EventsPage() {
  const [settings, setSettings] = useState<Reminder>({
    weekday: 1,
    time: "09:00",
    timezone: "UTC",
    uid: "",
  });
  const [errors, setErrors] = useState<ReturnType<typeof validateReminder>>({});
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let uid = "";
    try {
      uid = localStorage.getItem("noslop:events-reminder:uid") || "";
      if (!uid) {
        uid = `${crypto.randomUUID()}@noslop-marketing.lovable.app`;
        localStorage.setItem("noslop:events-reminder:uid", uid);
      }
    } catch {
      uid = `${crypto.randomUUID()}@noslop-marketing.lovable.app`;
    }
    setSettings((p) => ({
      ...p,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      uid,
    }));
  }, []);
  function download(e: FormEvent) {
    e.preventDefault();
    const found = validateReminder(settings);
    setErrors(found);
    setNotice("");
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`reminder-${first}`)?.focus();
      return;
    }
    try {
      const now = new Date().toISOString();
      const next = nextOccurrence(settings, now);
      void deliverBlob(
        new Blob([calendarReminder(settings, now)], { type: "text/calendar;charset=utf-8" }),
        "noslop-events-weekly.ics",
      );
      setNotice(
        `Next reminder: ${next.toPlainDate().toString()} at ${settings.time} (${settings.timezone}). Import the downloaded file into your calendar; it repeats weekly.`,
      );
    } catch {
      setNotice("Could not create the reminder. Check the time and time zone, then try again.");
    }
  }
  return (
    <div className="paper-grain min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <Link to="/" className="nav-link text-muted-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back to NoSlop
        </Link>
        <p className="mt-6 label-mono text-community-ink">Born at Shake & Ship</p>
        <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">
          Find your next community moment.
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          NoSlop won the{" "}
          <a href="https://grytphilly.com" target="_blank" rel="noreferrer" className="underline">
            GRYT × Lovable hackathon
          </a>
          . Keep up with the people who brought it together,
          using their official calendars and announcements.
        </p>
        <section className="mt-8 border-y border-border py-6" aria-labelledby="calendars-heading">
          <h2 id="calendars-heading" className="text-2xl font-bold">
            Go straight to the organizers
          </h2>
          <div className="mt-5 space-y-5">
            {[
              {
                name: "Lovable worldwide community events",
                url: EVENT_SOURCES.lovable,
                description:
                  "The official worldwide calendar for Lovable builder and community events.",
              },
              {
                name: "GRYT runs & community calendar",
                url: EVENT_SOURCES.gryt,
                description:
                  "Runs and community gatherings. This is not a builder-hackathon event feed.",
              },
              {
                name: "Lovable community Discord",
                url: EVENT_SOURCES.discord,
                description: "Follow official community announcements and conversations.",
              },
            ].map((item) => (
              <div key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nav-link font-semibold underline decoration-community-ink underline-offset-4"
                >
                  {item.name}
                  <ArrowUpRight className="h-4 w-4" />
                </a>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            Official source pages checked December 3, 2026. Dates, availability and registration
            live with the organizers.
          </p>
        </section>
        <section className="py-8" aria-labelledby="reminder-heading">
          <p className="label-mono text-community-ink">Your calendar / No signup</p>
          <h2 id="reminder-heading" className="mt-3 text-2xl font-bold">
            Remind me to check events
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            A weekly calendar reminder to check the official calendars. Not a live subscribed event
            feed or email service. Download the file, then choose whether to import it into your
            calendar.
          </p>
          <form noValidate onSubmit={download} className="mt-6">
            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="reminder-weekday" className="text-sm font-medium">
                  Weekday
                </label>
                <select
                  id="reminder-weekday"
                  className="brand-input h-12"
                  value={settings.weekday}
                  onChange={(e) => setSettings((p) => ({ ...p, weekday: Number(e.target.value) }))}
                  aria-invalid={Boolean(errors.weekday)}
                >
                  {WEEKDAYS.map((v, n) => (
                    <option key={v.code} value={n + 1}>
                      {v.label}
                    </option>
                  ))}
                </select>
                {errors.weekday && (
                  <p className="mt-1 text-sm text-destructive">{errors.weekday}</p>
                )}
              </div>
              <div>
                <label htmlFor="reminder-time" className="text-sm font-medium">
                  Local time
                </label>
                <input
                  id="reminder-time"
                  type="time"
                  className="brand-input h-12"
                  value={settings.time}
                  onChange={(e) => setSettings((p) => ({ ...p, time: e.target.value }))}
                  aria-invalid={Boolean(errors.time)}
                />
                {errors.time && <p className="mt-1 text-sm text-destructive">{errors.time}</p>}
              </div>
              <div>
                <label htmlFor="reminder-timezone" className="text-sm font-medium">
                  IANA time zone
                </label>
                <input
                  id="reminder-timezone"
                  className="brand-input h-12"
                  value={settings.timezone}
                  onChange={(e) => setSettings((p) => ({ ...p, timezone: e.target.value.trim() }))}
                  aria-invalid={Boolean(errors.timezone)}
                  aria-describedby="timezone-help"
                />
                {errors.timezone && (
                  <p className="mt-1 text-sm text-destructive">{errors.timezone}</p>
                )}
              </div>
            </div>
            <p id="timezone-help" className="mt-3 text-xs leading-relaxed text-muted-foreground">
              The reminder keeps your chosen local time across daylight saving changes. A
              nonexistent spring-forward time is skipped; a repeated fall-back time uses the earlier
              occurrence. Timezone transitions for the next five years are included; regenerate
              later if local rules change.
            </p>
            <Button type="submit" variant="signal" size="xl" className="mt-5">
              <Download />
              Download weekly reminder
            </Button>
            <p role="status" className="mt-4 text-sm leading-relaxed text-signal">
              {notice}
            </p>
          </form>
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <CalendarDays className="h-4 w-4 shrink-0" />
            No account access, email signup or automatic event research. A browser-only reminder ID
            is stored to keep repeated downloads identifiable.
          </p>
        </section>
      </main>
    </div>
  );
}
