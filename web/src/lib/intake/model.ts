import { z } from "zod";
import { buildProfile, type BrandAnswers } from "@/lib/brand-profile";
export const INTAKE_KEY = "noslop:intake:v1";
export const ACCESS_STATES = [
  "not connected",
  "available to my agent",
  "read-only verified",
  "publishing verified",
] as const;
export const PERMISSIONS = ["research", "analytics", "drafts", "publishing"] as const;
export const RIGHTS = ["unknown", "owned", "licensed", "permission needed"] as const;
export const ROLES = ["intentions", "content", "guidelines"] as const;
const text = z.string().max(250000);
const accessSchema = z.object({
  id: text,
  channel: text,
  url: text,
  state: z.enum(ACCESS_STATES),
  permission: z.enum(PERMISSIONS),
});
const peerSchema = z.object({
  id: text,
  name: text,
  url: text,
  relevance: text,
  positioning: text,
  audience: text,
  format: text,
  excerpt: text,
  source: text,
  date: text,
});
export const assetSchema = z.object({
  id: text,
  original_filename: text,
  archive_filename: text,
  role: z.enum(ROLES),
  mime: text,
  bytes: z.number().nonnegative(),
  text: text,
  context: text,
  rights: z.enum(RIGHTS),
  duration: z.number().nonnegative().nullable(),
  inspection_status: z.enum(["text_supplied_not_verified", "metadata_only_not_inspected"]),
});
export const intakeSchema = z.object({
  brand: z.object({ name: text, audience: text, story: text, voice: text, action: text }),
  intention: z.object({
    goal: text,
    action: text,
    challenge: text,
    thirty_days: text,
    capacity: text,
  }),
  access: z.array(accessSchema).max(30),
  assets: z.array(assetSchema).max(200),
  content_urls: z
    .array(z.object({ id: text, url: text, context: text, rights: z.enum(RIGHTS) }))
    .max(50),
  training: z.object({ sounds_like_us: text, avoid: text, corrections: text }),
  contemporaries: z.array(peerSchema).max(3),
  profile: z
    .custom<ReturnType<typeof buildProfile> | null>(
      (v) =>
        v === null ||
        (typeof v === "object" && v !== null && "schema_version" in v && v.schema_version === 1),
    )
    .nullable(),
});
export type Intake = z.infer<typeof intakeSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Access = z.infer<typeof accessSchema>;
export type Peer = z.infer<typeof peerSchema>;
export function emptyIntake(): Intake {
  return {
    brand: { name: "", audience: "", story: "", voice: "", action: "" },
    intention: { goal: "", action: "", challenge: "", thirty_days: "", capacity: "" },
    access: [],
    assets: [],
    content_urls: [],
    training: { sounds_like_us: "", avoid: "", corrections: "" },
    contemporaries: [],
    profile: null,
  };
}
export function intakeFromProfile(a: BrandAnswers): Intake {
  const i = emptyIntake();
  i.profile = buildProfile(a);
  i.brand = {
    name: a.name,
    audience: a.audience,
    story: a.story,
    voice: a.notes,
    action: a.action,
  };
  i.intention.action = a.action;
  i.intention.capacity = a.capacity ? `${a.capacity} posts per week` : "";
  i.training.avoid = a.avoid;
  return i;
}
export function restoreIntake(raw: string): Intake | null {
  try {
    const parsed = intakeSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export function saveIntake(storage: Pick<Storage, "setItem">, intake: Intake) {
  try {
    storage.setItem(INTAKE_KEY, JSON.stringify(intake));
    return true;
  } catch {
    return false;
  }
}
export function snapshot(intake: Intake) {
  return JSON.stringify(intake);
}
export function auditIsCurrent(intake: Intake, auditedSnapshot: string) {
  return snapshot(intake) === auditedSnapshot;
}
export function safePublicUrl(url: string) {
  try {
    const u = new URL(url);
    return (
      ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      !/^(localhost|127\.|\[?::1)/i.test(u.hostname) &&
      !/[?&](?:token|key|api_key|secret|access_token|password)=/i.test(url)
    );
  } catch {
    return false;
  }
}
export function validObservationDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return (
    Number.isFinite(d.getTime()) &&
    d.toISOString().slice(0, 10) === date &&
    date <= new Date().toISOString().slice(0, 10)
  );
}
export function peerHasEvidence(p: Peer) {
  return Boolean(p.excerpt.trim() && safePublicUrl(p.source) && validObservationDate(p.date));
}
export const quote = (s: string, max = 280) =>
  s.trim() ? s.trim().slice(0, max) + (s.trim().length > max ? "…" : "") : "Not supplied";
