import { describe, expect, it } from "vitest";
import { WAITLIST_ROLES, waitlistSchema } from "@/lib/waitlist.schema";

describe("waitlistSchema", () => {
  it("accepts a valid submission with email, optional name, and allowed role", () => {
    const parsed = waitlistSchema.safeParse({
      email: "  Maya@example.com  ",
      name: "  Maya Lin ",
      role: "Artist",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        email: "Maya@example.com",
        name: "Maya Lin",
        role: "Artist",
        website: "",
      });
    }
  });

  it("allows omitting the optional name or passing whitespace", () => {
    const parsed = waitlistSchema.safeParse({
      email: "editor@example.com",
      name: "   ",
      role: "Manager or editor",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBeUndefined();
    }
  });

  it("supports all four requested waitlist roles", () => {
    expect(WAITLIST_ROLES).toEqual(["Artist", "Brand", "Manager or editor", "Other"]);
    for (const role of WAITLIST_ROLES) {
      const parsed = waitlistSchema.safeParse({ email: "test@example.com", role });
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects empty or invalid email addresses", () => {
    expect(waitlistSchema.safeParse({ email: "", role: "Brand" }).success).toBe(false);
    expect(waitlistSchema.safeParse({ email: "not-an-email", role: "Brand" }).success).toBe(false);
  });

  it("rejects roles outside the allowed list", () => {
    const parsed = waitlistSchema.safeParse({
      email: "someone@example.com",
      role: "Bot operator",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("optional role and honeypot", () => {
  it("stores a blank role as null, not an empty string", () => {
    expect(waitlistSchema.parse({ email: "a@example.com", role: "" }).role).toBeNull();
  });
  it("allows omitting the role", () => {
    expect(waitlistSchema.parse({ email: "a@example.com" }).role).toBeNull();
  });
  it("validates the honeypot type and length", () => {
    expect(waitlistSchema.safeParse({ email: "a@example.com", website: 42 }).success).toBe(false);
    expect(waitlistSchema.safeParse({ email: "a@example.com", website: "x".repeat(1001) }).success).toBe(false);
  });
});
