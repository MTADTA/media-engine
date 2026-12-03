import { expect, it } from "vitest";
import { EMPTY_ANSWERS, buildProfile, buildEngineConfig, starterPrompt } from "@/lib/brand-profile";
it("fresh starter exports contain only empty/generic fields, no creator-specific defaults", () => {
  const p = buildProfile(EMPTY_ANSWERS);
  expect(p.brand.name).toBe("");
  expect(p.brand.kind).toBe("Other");
  expect(p.assets).toEqual([]);
  expect(p.connections).toEqual([]);
  expect(p.voice).toEqual({ notes: [], avoid: [], examples: [] });
  expect(buildEngineConfig(EMPTY_ANSWERS).handles).toEqual({});
  expect(p.story.verified_facts).toEqual([]);
  expect(p.audience.who).toBe("");
  expect(p.audience.desired_action).toBe("");
  expect(p.publishing.mode).toBe("dry_run");
  expect(buildEngineConfig(EMPTY_ANSWERS).publisher.default).toBe("dry_run");
});
