import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { joinWaitlist } from "@/lib/waitlist.functions";
import { WAITLIST_ROLES, waitlistSchema, type WaitlistRole } from "@/lib/waitlist.schema";

type FieldErrors = Partial<Record<"email" | "name" | "role", string>>;

export function WaitlistForm() {
  const submitWaitlist = useServerFn(joinWaitlist);
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<WaitlistRole | "">("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  function focusFirstError(errors: FieldErrors) {
    const field = (["email", "name", "role"] as const).find(key => errors[key]);
    if (field) requestAnimationFrame(() => document.getElementById(`waitlist-${field}`)?.focus());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = waitlistSchema.safeParse({
      email,
      name,
      role,
      website,
    });

    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "email" || key === "name" || key === "role") && !errors[key]) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      focusFirstError(errors);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = parsed.data.name
        ? { email: parsed.data.email, name: parsed.data.name, role: parsed.data.role, website: parsed.data.website }
        : { email: parsed.data.email, role: parsed.data.role, website: parsed.data.website };
      const result = await submitWaitlist({ data: payload });

      if (result.status === "created") {
        setSubmittedEmail(parsed.data.email.toLowerCase());
        setEmail("");
        setName("");
        setRole("");
        return;
      }

      if (result.status === "invalid") {
        setFieldErrors(result.fieldErrors);
        focusFirstError(result.fieldErrors);
        return;
      }

      setFormError(result.message);
    } catch {
      setFormError("We could not reach the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submittedEmail) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-xl border border-signal-border bg-signal-soft p-6 sm:p-8"
      >
        <div className="flex items-start gap-4">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-signal text-signal-foreground"
            aria-hidden="true"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
          </span>
          <div>
            <h3 className="text-xl font-semibold text-foreground">You&apos;re on the list.</h3>
            <p className="mt-2 text-base leading-relaxed text-foreground/85">
              We saved <span className="font-mono text-sm">{submittedEmail}</span> for early access.
              One email when early access opens. No list sharing, ever.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8"
    >
      <input type="text" name="website" value={website} onChange={event => setWebsite(event.target.value)} hidden tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <div className="space-y-5">
        <div>
          <label htmlFor="waitlist-email" className="block text-sm font-medium text-foreground">
            Email <span className="font-mono text-xs text-muted-foreground">(required)</span>
          </label>
          <input
            id="waitlist-email"
            name="email"
            type="email"
            maxLength={255}
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldErrors.email) {
                setFieldErrors(({ email: _removed, ...rest }) => rest);
              }
              if (formError) setFormError(null);
            }}
            placeholder="you@example.com"
            aria-invalid={Boolean(fieldErrors.email)}
            {...(fieldErrors.email ? { "aria-describedby": "waitlist-email-error" } : {})}
            className="mt-1.5 block h-11 w-full rounded-md border border-input bg-background px-3.5 text-base text-foreground placeholder:text-muted-foreground/70"
          />
          {fieldErrors.email && (
            <p id="waitlist-email-error" className="mt-1.5 text-sm text-destructive">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="waitlist-name" className="block text-sm font-medium text-foreground">
            Name <span className="font-mono text-xs text-muted-foreground">(optional)</span>
          </label>
          <input
            id="waitlist-name"
            name="name"
            type="text"
            maxLength={120}
            autoComplete="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (fieldErrors.name) {
                setFieldErrors(({ name: _removed, ...rest }) => rest);
              }
            }}
            placeholder="Your name or project"
            aria-invalid={Boolean(fieldErrors.name)}
            {...(fieldErrors.name ? { "aria-describedby": "waitlist-name-error" } : {})}
            className="mt-1.5 block h-11 w-full rounded-md border border-input bg-background px-3.5 text-base text-foreground placeholder:text-muted-foreground/70"
          />
          {fieldErrors.name && (
            <p id="waitlist-name-error" className="mt-1.5 text-sm text-destructive">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="waitlist-role" className="block text-sm font-medium text-foreground">
            Role <span className="font-mono text-xs text-muted-foreground">(optional)</span>
          </label>
          <select
            id="waitlist-role"
            name="role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value as WaitlistRole | "");
              if (fieldErrors.role) {
                setFieldErrors(({ role: _removed, ...rest }) => rest);
              }
            }}
            aria-invalid={Boolean(fieldErrors.role)}
            {...(fieldErrors.role ? { "aria-describedby": "waitlist-role-error" } : {})}
            className="mt-1.5 block h-11 w-full rounded-md border border-input bg-background px-3.5 text-base text-foreground"
          >
            <option value="">Select your role (optional)</option>
            {WAITLIST_ROLES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {fieldErrors.role && (
            <p id="waitlist-role-error" className="mt-1.5 text-sm text-destructive">
              {fieldErrors.role}
            </p>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
          >
            {formError}
          </div>
        )}

        <Button
          type="submit"
          variant="signal"
          size="xl"
          disabled={isSubmitting}
          className="w-full"
        >
          {isSubmitting ? "Saving your spot..." : "Get early access"}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">One email when early access opens. No list sharing, ever.</p>
      </div>
    </form>
  );
}