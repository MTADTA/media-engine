import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { CopyBlock } from "@/components/CopyBlock";
import { PRODUCT_LINKS } from "@/lib/product-links";
import {
  CHANNELS,
  EMPTY_ANSWERS,
  STORAGE_KEY,
  buildProfile,
  buildEngineConfig,
  downloadJson,
  restoreAnswers,
  slugify,
  starterPrompt,
  validateBrand,
  type BrandAnswers,
  type BrandErrors,
} from "@/lib/brand-profile";
const title = "Set up your brand | NoSlop";
const description =
  "Create a private NoSlop brand profile in your browser. Download dry-run engine settings and a starter prompt for your own file-reading agent.";
export const Route = createFileRoute("/start")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://noslop-marketing.lovable.app/start" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://noslop-marketing.lovable.app/start" }],
  }),
  component: BrandSetup,
});
function BrandSetup() {
  const [answers, setAnswers] = useState<BrandAnswers>({ ...EMPTY_ANSWERS });
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<BrandErrors>({});
  const [ready, setReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const slugEdited = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? restoreAnswers(raw) : null;
      if (saved) {
        setAnswers(saved);
        slugEdited.current = saved.slug !== slugify(saved.name);
      }
    } catch {
      setStorageStatus(
        "Browser saving is unavailable. You can still complete setup and download your files.",
      );
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (JSON.stringify(answers) === JSON.stringify(EMPTY_ANSWERS))
        localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
    } catch {
      setStorageStatus(
        "Browser saving is unavailable. Keep this tab open until you download your files.",
      );
    }
  }, [answers, ready]);
  function update<K extends keyof BrandAnswers>(key: K, value: BrandAnswers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }
  function go(next: number) {
    setStep(next);
    setErrors({});
    setNotice("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  function next(event: FormEvent) {
    event.preventDefault();
    const found = validateBrand(answers, step);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) requestAnimationFrame(() => document.getElementById(`brand-${first}`)?.focus());
    else go(step + 1);
  }
  function reset() {
    setAnswers({ ...EMPTY_ANSWERS });
    slugEdited.current = false;
    setStep(1);
    setErrors({});
    setConfirmReset(false);
    setNotice("Local answers cleared.");
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      setStorageStatus("Browser storage is unavailable. Answers in this tab were cleared.");
    }
    requestAnimationFrame(() => heading.current?.focus());
  }
  function exportFile(engine: boolean) {
    const found = validateBrand(answers, 3);
    if (Object.keys(found).length) {
      setErrors(found);
      go(Object.keys(validateBrand(answers, 1)).length ? 1 : 2);
      return;
    }
    downloadJson(
      engine ? buildEngineConfig(answers) : buildProfile(answers),
      engine ? "brand.json" : "brand-profile.json",
    );
    setNotice(`${engine ? "Engine config" : "Brand profile"} downloaded.`);
  }
  const field = (
    key: Exclude<keyof BrandAnswers, "channels">,
    label: string,
    multiline = false,
    hint = "",
    required = false,
  ) => (
    <div>
      <label htmlFor={`brand-${key}`} className="block text-sm font-medium">
        {label}
        {required && <span className="text-signal"> *</span>}
      </label>
      {hint && (
        <p id={`hint-${key}`} className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}
      {multiline ? (
        <textarea
          id={`brand-${key}`}
          value={answers[key]}
          onChange={(e) => update(key, e.target.value)}
          rows={3}
          className="brand-input min-h-24 py-3"
          aria-invalid={Boolean(errors[key])}
          aria-describedby={`${hint ? `hint-${key} ` : ""}${errors[key] ? `error-${key}` : ""}`}
        />
      ) : (
        <input
          id={`brand-${key}`}
          value={answers[key]}
          onChange={(e) => {
            if (key === "name") {
              const name = e.target.value;
              setAnswers((prev) => ({
                ...prev,
                name,
                slug: slugEdited.current ? prev.slug : slugify(name),
              }));
              setErrors({});
            } else {
              if (key === "slug") slugEdited.current = true;
              update(key, e.target.value);
            }
          }}
          className="brand-input h-12"
          required={required}
          inputMode={key === "capacity" ? "numeric" : "text"}
          {...(key === "slug" ? { maxLength: 64, autoCapitalize: "none", spellCheck: false } : {})}
          aria-invalid={Boolean(errors[key])}
          aria-describedby={`${hint ? `hint-${key} ` : ""}${errors[key] ? `error-${key}` : ""}`}
        />
      )}
      {errors[key] && (
        <p id={`error-${key}`} className="mt-1 text-sm text-destructive">
          {errors[key]}
        </p>
      )}
    </div>
  );
  return (
    <div className="paper-grain min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="nav-link text-sm text-muted-foreground">
            <ArrowLeft className="h-4 w-4" />
            Back to NoSlop
          </Link>
          <Button variant="ghost" className="min-h-11" onClick={() => setConfirmReset(true)}>
            <RotateCcw />
            Reset
          </Button>
        </div>
        <p className="label-mono mt-5 text-signal">Private brand setup</p>
        <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">Your story starts here.</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          A few details for a first batch that sounds like you. No accounts to connect and nothing
          to publish.
        </p>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Your answers stay only in this browser’s local storage. They are never sent to NoSlop or
          the waitlist. Downloaded files and anything you share with your own agent are under your
          control.
        </p>
        {storageStatus && (
          <p role="status" className="mt-3 text-sm text-amber">
            {storageStatus}
          </p>
        )}
        {confirmReset && (
          <div
            role="alert"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-subtle p-4"
          >
            <p className="text-sm">
              Clear all local answers? Download your files first if you want to keep them.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="min-h-11" onClick={() => setConfirmReset(false)}>
                Keep answers
              </Button>
              <Button variant="neutralAction" className="min-h-11" onClick={reset}>
                Clear local answers
              </Button>
            </div>
          </div>
        )}
        <ol
          aria-label="Setup progress"
          className="my-8 grid grid-cols-3 border-y border-border py-5"
        >
          {["Your brand", "Voice & channels", "Ready to use"].map((label, i) => (
            <li
              key={label}
              aria-current={step === i + 1 ? "step" : undefined}
              className={`flex flex-col gap-2 text-sm sm:flex-row sm:items-center ${step === i + 1 ? "font-semibold text-signal" : "text-muted-foreground"}`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${step > i + 1 ? "border-signal bg-signal text-signal-foreground" : "border-border"}`}
              >
                {step > i + 1 ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-bold focus:outline-none">
          {step === 1
            ? "Tell us about your brand"
            : step === 2
              ? "Keep your voice yours"
              : `${answers.name.trim()}, ready for a first batch.`}
        </h2>
        {!ready ? (
          <p role="status" className="mt-5">
            Loading your local answers...
          </p>
        ) : step < 3 ? (
          <form noValidate onSubmit={next} className="mt-6">
            <div className="grid gap-6 sm:grid-cols-2">
              {step === 1 ? (
                <>
                  {field("name", "Brand name", false, "", true)}
                  {field(
                    "slug",
                    "Brand slug",
                    false,
                    "Used for your local brand folder. Lowercase letters, digits and hyphens.",
                    true,
                  )}
                  {field(
                    "kind",
                    "Kind / type",
                    false,
                    "Describe your brand in your own words, or enter Other.",
                  )}
                  {field(
                    "website",
                    "Website (optional)",
                    false,
                    "A full address, such as https://example.com.",
                  )}
                  <div className="sm:col-span-2">
                    {field("story", "Your story / what you do", true)}
                  </div>
                  {field("audience", "Who is it for?", true)}
                  {field("action", "What would you like people to do?", true)}
                </>
              ) : (
                <>
                  <div>
                    {field(
                      "notes",
                      "Voice notes",
                      true,
                      "One note per line. What should your content sound like?",
                    )}
                  </div>
                  <div>
                    {field("avoid", "Words or approaches to avoid", true, "One item per line.")}
                  </div>
                  <fieldset className="sm:col-span-2">
                    <legend className="text-sm font-medium">
                      Channels <span className="text-signal">*</span>
                    </legend>
                    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                      {CHANNELS.map((channel, i) => (
                        <label
                          key={channel}
                          className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                        >
                          <input
                            id={i === 0 ? "brand-channels" : `channel-${channel}`}
                            type="checkbox"
                            checked={answers.channels.includes(channel)}
                            onChange={(e) =>
                              update(
                                "channels",
                                e.target.checked
                                  ? [...answers.channels, channel]
                                  : answers.channels.filter((c) => c !== channel),
                              )
                            }
                            className="h-5 w-5 accent-signal"
                            aria-invalid={Boolean(errors.channels)}
                            aria-describedby={errors.channels ? "error-channels" : undefined}
                          />
                          {channel === "youtube"
                            ? "YouTube"
                            : channel.charAt(0).toUpperCase() + channel.slice(1)}
                        </label>
                      ))}
                    </div>
                    {errors.channels && (
                      <p id="error-channels" className="mt-1 text-sm text-destructive">
                        {errors.channels}
                      </p>
                    )}
                  </fieldset>
                  {field(
                    "timezone",
                    "Time zone",
                    false,
                    "For example UTC, Europe/London or America/New_York.",
                    true,
                  )}
                  {field(
                    "capacity",
                    "Weekly capacity (optional)",
                    false,
                    "A realistic whole number of posts per week. Zero is fine.",
                  )}
                </>
              )}
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
              <Button
                variant="outline"
                className="min-h-12"
                disabled={step === 1}
                onClick={() => go(step - 1)}
                type="button"
              >
                <ArrowLeft />
                Back
              </Button>
              <Button variant="signal" size="xl" type="submit">
                {step === 2 ? "Review profile" : "Next"}
                <ArrowRight />
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-6">
            <div className="grid gap-x-8 gap-y-6 border-b border-border pb-6 sm:grid-cols-2">
              <div>
                <h3 className="label-mono text-muted-foreground">Your brand</h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <div>
                    <dt className="inline font-semibold">Folder: </dt>
                    <dd className="inline break-all font-mono">brands/{answers.slug}/</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Kind: </dt>
                    <dd className="inline">{answers.kind || "Other"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Website: </dt>
                    <dd className="inline break-all">{answers.website || "Not provided"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Story</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {answers.story || "To explore with your agent"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Audience / action</dt>
                    <dd className="mt-1 text-muted-foreground">
                      {answers.audience || "To define"} / {answers.action || "To define"}
                    </dd>
                  </div>
                </dl>
                <Button variant="link" className="min-h-11 px-0" onClick={() => go(1)}>
                  Edit brand details
                </Button>
              </div>
              <div>
                <h3 className="label-mono text-muted-foreground">Voice & channels</h3>
                <p className="mt-3 text-sm">
                  {answers.channels.join(", ")} · {answers.timezone}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Weekly capacity: {answers.capacity || "Not set"}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm">
                  <strong>Voice: </strong>
                  {answers.notes || "To explore with your agent"}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm">
                  <strong>Avoid: </strong>
                  {answers.avoid || "Nothing specified"}
                </p>
                <Button variant="link" className="min-h-11 px-0" onClick={() => go(2)}>
                  Edit voice & channels
                </Button>
              </div>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button variant="signal" size="xl" onClick={() => exportFile(false)}>
                <Download />
                Download profile
              </Button>
              <Button variant="outline" size="xl" onClick={() => exportFile(true)}>
                <Download />
                Download engine config
              </Button>
              <Button asChild variant="outline" size="xl">
                <a href={PRODUCT_LINKS.skill} target="_blank" rel="noopener noreferrer">
                  <Download />
                  Download skill
                </a>
              </Button>
            </div>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              Place <strong className="font-mono text-foreground">brand.json</strong> in{" "}
              <span className="break-all font-mono">brands/{answers.slug}/</span> in your local
              engine. Keep the richer{" "}
              <strong className="font-mono text-foreground">brand-profile.json</strong> private
              alongside it. Your config starts in dry run, every channel capped at zero, with a fake
              model provider and no assumed connections.
            </p>
            <Button asChild variant="link" className="mt-3 min-h-12 px-0">
              <Link to="/intake">
                Add materials & run an audit <ArrowRight />
              </Link>
            </Button>
            <CopyBlock label="Starter prompt" text={starterPrompt(answers)} />
            <p className="text-sm text-muted-foreground">
              Install the skill first, then share this prompt with an agent that can read your
              files. Bring real available assets; let the agent ask for what is missing.
            </p>
            <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-border pt-5">
              <Button variant="outline" className="min-h-12" onClick={() => go(2)}>
                <ArrowLeft />
                Back
              </Button>
              <Button variant="ghost" className="min-h-12" onClick={() => setConfirmReset(true)}>
                <RotateCcw />
                Clear local answers
              </Button>
            </div>
          </div>
        )}
        <p role="status" aria-live="polite" className="mt-4 min-h-6 text-sm text-signal">
          {notice}
        </p>
      </main>
    </div>
  );
}
