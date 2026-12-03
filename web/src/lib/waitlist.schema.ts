import { z } from "zod";

export const WAITLIST_ROLES = [
  "Artist",
  "Brand",
  "Manager or editor",
  "Other",
] as const;

export type WaitlistRole = (typeof WAITLIST_ROLES)[number];

export const waitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email address.")
    .max(255, "Email must be 255 characters or fewer.")
    .email("Enter a valid email address."),
  name: z
    .string()
    .trim()
    .max(120, "Name must be 120 characters or fewer.")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  role: z.union([z.enum(WAITLIST_ROLES), z.literal(""), z.null()]).optional()
    .transform((value) => value || null),
  website: z.string().max(1000).optional().default(""),
});

export type WaitlistInput = z.input<typeof waitlistSchema>;
export type WaitlistPayload = z.output<typeof waitlistSchema>;

export type WaitlistResult =
  | { status: "created" }
  | { status: "invalid"; fieldErrors: Partial<Record<"email" | "name" | "role", string>> }
  | { status: "error"; message: string };