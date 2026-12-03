export const CHANNELS = ["instagram", "tiktok", "youtube", "facebook", "threads"] as const;
export type Channel = (typeof CHANNELS)[number];
export const STORAGE_KEY = "noslop:brand-onboarding:v1";
export interface BrandAnswers {
  name: string;
  slug: string;
  kind: string;
  website: string;
  story: string;
  audience: string;
  action: string;
  notes: string;
  avoid: string;
  channels: Channel[];
  timezone: string;
  capacity: string;
}
export const EMPTY_ANSWERS: BrandAnswers = {
  name: "",
  slug: "",
  kind: "",
  website: "",
  story: "",
  audience: "",
  action: "",
  notes: "",
  avoid: "",
  channels: [],
  timezone: "UTC",
  capacity: "",
};
export function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}
export type BrandErrors = Partial<Record<keyof BrandAnswers, string>>;
export function validateBrand(a: BrandAnswers, step: number): BrandErrors {
  const errors: BrandErrors = {};
  if (step === 1 || step === 3) {
    if (!a.name.trim()) errors.name = "Enter your brand name.";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug) || a.slug.length > 64)
      errors.slug = "Use up to 64 lowercase letters, digits, and single hyphens between words.";
    if (a.website.trim()) {
      try {
        const url = new URL(a.website);
        if (!["http:", "https:"].includes(url.protocol))
          errors.website = "Use an http or https website address.";
      } catch {
        errors.website = "Enter a full website address, such as https://example.com.";
      }
    }
  }
  if (step === 2 || step === 3) {
    if (!a.channels.length || a.channels.some((c) => !CHANNELS.includes(c)))
      errors.channels = "Choose at least one channel.";
    try {
      if (!a.timezone.trim()) throw new Error();
      new Intl.DateTimeFormat("en", { timeZone: a.timezone.trim() }).format();
    } catch {
      errors.timezone = "Enter a valid time zone, such as America/New_York or UTC.";
    }
    if (
      a.capacity.trim() &&
      (!/^\d+$/.test(a.capacity.trim()) || !Number.isSafeInteger(Number(a.capacity)))
    )
      errors.capacity = "Enter a whole number of posts, zero or more.";
  }
  return errors;
}
const lines = (s: string) =>
  s
    .split(/\n/)
    .map((v) => v.trim())
    .filter(Boolean);
export function buildProfile(a: BrandAnswers) {
  return {
    schema_version: 1,
    brand: {
      slug: a.slug,
      name: a.name.trim(),
      kind: a.kind.trim() || "Other",
      website: a.website.trim(),
      timezone: a.timezone.trim(),
    },
    story: {
      what_we_do: a.story.trim(),
      why_it_matters: "",
      current_chapter: "",
      verified_facts: [],
    },
    audience: { who: a.audience.trim(), desired_action: a.action.trim(), success_measure: "" },
    voice: { notes: lines(a.notes), avoid: lines(a.avoid), examples: [] },
    channels: [...a.channels],
    assets: [],
    capacity: { posts_per_week: a.capacity.trim() ? Number(a.capacity) : null, review_owner: "" },
    connections: [],
    routines: {
      daily: "Check ready supply and due results",
      weekly: "Research, test, learn",
      monthly: "Review outcomes and workload",
      scheduled: false,
    },
    publishing: { mode: "dry_run", requires_exact_approval: true },
  };
}
export function buildEngineConfig(a: BrandAnswers) {
  return {
    slug: a.slug,
    name: a.name.trim(),
    kind: a.kind.trim() || "Other",
    timezone: a.timezone.trim(),
    handles: {},
    platforms: [...a.channels],
    content_types: ["story", "behind_the_scenes", "demonstration"],
    caps: Object.fromEntries(a.channels.map((c) => [c, 0])),
    voice: { notes: lines(a.notes), avoid: lines(a.avoid) },
    publisher: { default: "dry_run" },
    model: { provider: "fake" },
  };
}
export function starterPrompt(a: BrandAnswers) {
  return `Read the installed noslop-marketing skill and use it to onboard my brand and prepare my first content batch. Use real available clips, voice notes, photos, demonstrations, and everyday work. Ask for missing assets and verify account connections and eligibility rather than assuming them. Keep publishing in dry run and require a human Yes for each exact package. Here is my private brand profile:\n\n${JSON.stringify(buildProfile(a), null, 2)}`;
}
export function restoreAnswers(raw: string): BrandAnswers | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const v = value as Record<string, unknown>;
    const result = { ...EMPTY_ANSWERS };
    for (const key of Object.keys(EMPTY_ANSWERS) as (keyof BrandAnswers)[]) {
      if (key === "channels")
        result.channels = Array.isArray(v[key])
          ? v[key].filter(
              (c): c is Channel =>
                typeof c === "string" && CHANNELS.some((channel) => channel === c),
            )
          : [];
      else if (typeof v[key] === "string") result[key] = v[key];
    }
    return result;
  } catch {
    return null;
  }
}
export function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
