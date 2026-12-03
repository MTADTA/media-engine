import { describe, expect, it } from "vitest";
import {
  buildEngineConfig,
  buildProfile,
  CHANNELS,
  EMPTY_ANSWERS,
  restoreAnswers,
  slugify,
  starterPrompt,
  validateBrand,
  type BrandAnswers,
} from "@/lib/brand-profile";
const brand = (override: Partial<BrandAnswers> = {}): BrandAnswers => ({
  ...EMPTY_ANSWERS,
  name: "My Brand",
  slug: "my-brand",
  channels: ["instagram", "tiktok"],
  ...override,
});
describe("Private brand onboarding rules", () => {
  it("requires a brand name", () => {
    expect(validateBrand(brand({ name: "  " }), 1).name).toBeDefined();
  });
  it("generates a safe lowercase editable slug from the brand name", () => {
    expect(slugify("My Brand!")).toBe("my-brand");
    expect(slugify("Café & Stories")).toBe("cafe-stories");
  });
  it("limits slugs to 64 characters", () => {
    expect(slugify("a".repeat(80))).toHaveLength(64);
    expect(validateBrand(brand({ slug: "a".repeat(65) }), 1).slug).toBeDefined();
    expect(validateBrand(brand({ slug: "a".repeat(64) }), 1).slug).toBeUndefined();
  });
  it("rejects unsafe slug characters", () => {
    for (const slug of ["../brand", "Brand", "a_b", "-brand", "a--b", ""])
      expect(validateBrand(brand({ slug }), 1).slug).toBeDefined();
  });
  it("allows open brand types and an optional website", () => {
    expect(validateBrand(brand({ kind: "Community garden", website: "" }), 1)).toEqual({});
    expect(buildProfile(brand({ kind: "Community garden" })).brand.kind).toBe("Community garden");
  });
  it("accepts http and https websites but rejects unsafe or incomplete URLs", () => {
    expect(validateBrand(brand({ website: "https://example.com" }), 1).website).toBeUndefined();
    expect(validateBrand(brand({ website: "javascript:alert(1)" }), 1).website).toBeDefined();
    expect(validateBrand(brand({ website: "example.com" }), 1).website).toBeDefined();
  });
  it("requires at least one of the five supported channels", () => {
    expect(CHANNELS).toEqual(["instagram", "tiktok", "youtube", "facebook", "threads"]);
    expect(validateBrand(brand({ channels: [] }), 2).channels).toBeDefined();
    expect(validateBrand(brand({ channels: ["threads"] }), 2).channels).toBeUndefined();
  });
  it("validates a required Intl time zone", () => {
    expect(validateBrand(brand({ timezone: "" }), 2).timezone).toBeDefined();
    expect(validateBrand(brand({ timezone: "Mars/Olympus" }), 2).timezone).toBeDefined();
    expect(validateBrand(brand({ timezone: "America/New_York" }), 2).timezone).toBeUndefined();
  });
  it("keeps optional capacity null, accepts zero, and rejects fractional or negative capacity", () => {
    expect(buildProfile(brand()).capacity.posts_per_week).toBeNull();
    expect(buildProfile(brand({ capacity: "0" })).capacity.posts_per_week).toBe(0);
    expect(buildProfile(brand({ capacity: "3" })).capacity.posts_per_week).toBe(3);
    for (const capacity of ["-1", "1.5", "abc"])
      expect(validateBrand(brand({ capacity }), 2).capacity).toBeDefined();
  });
  it("exports the complete schema version 1 private profile with no assumed assets or connections", () => {
    expect(
      buildProfile(
        brand({
          story: "We grow food",
          audience: "Neighbors",
          action: "Visit us",
          notes: "Friendly\n\nSpecific",
          avoid: "Hype\nClaims",
        }),
      ),
    ).toEqual({
      schema_version: 1,
      brand: { slug: "my-brand", name: "My Brand", kind: "Other", website: "", timezone: "UTC" },
      story: {
        what_we_do: "We grow food",
        why_it_matters: "",
        current_chapter: "",
        verified_facts: [],
      },
      audience: { who: "Neighbors", desired_action: "Visit us", success_measure: "" },
      voice: { notes: ["Friendly", "Specific"], avoid: ["Hype", "Claims"], examples: [] },
      channels: ["instagram", "tiktok"],
      assets: [],
      capacity: { posts_per_week: null, review_owner: "" },
      connections: [],
      routines: {
        daily: "Check ready supply and due results",
        weekly: "Research, test, learn",
        monthly: "Review outcomes and workload",
        scheduled: false,
      },
      publishing: { mode: "dry_run", requires_exact_approval: true },
    });
  });
  it("exports a separate engine config with zero caps, dry run and a fake model", () => {
    expect(buildEngineConfig(brand({ channels: ["facebook", "youtube"] }))).toEqual({
      slug: "my-brand",
      name: "My Brand",
      kind: "Other",
      timezone: "UTC",
      handles: {},
      platforms: ["facebook", "youtube"],
      content_types: ["story", "behind_the_scenes", "demonstration"],
      caps: { facebook: 0, youtube: 0 },
      voice: { notes: [], avoid: [] },
      publisher: { default: "dry_run" },
      model: { provider: "fake" },
    });
  });
  it("embeds the actual profile in the starter prompt and asks to verify connections", () => {
    const prompt = starterPrompt(brand());
    expect(prompt).toContain(JSON.stringify(buildProfile(brand()), null, 2));
    expect(prompt).toContain("Read the installed noslop-marketing skill");
    expect(prompt).toContain("verify account connections");
    expect(prompt).toContain("real available");
  });
  it("restores local answers without accepting unknown channels or corrupted saved data", () => {
    expect(restoreAnswers(JSON.stringify(brand()))).toEqual(brand());
    expect(restoreAnswers("{bad")).toBeNull();
    expect(restoreAnswers("null")).toBeNull();
    expect(restoreAnswers('{"channels":["instagram","unknown"],"name":42}')?.channels).toEqual([
      "instagram",
    ]);
    expect(restoreAnswers('{"name":42}')?.name).toBe("");
  });
});
