import { describe, expect, it, vi, beforeEach } from "vitest";

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ insert }) },
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ inputValidator: () => ({ handler: (fn: unknown) => fn }) }),
}));
import { insertWaitlistEntry } from "@/lib/waitlist.server";
import { joinWaitlist } from "@/lib/waitlist.functions";
import type { WaitlistInput, WaitlistResult } from "@/lib/waitlist.schema";

// The mock exposes the actual handler, without RPC transport.
const handler = joinWaitlist as unknown as (arg: { data: WaitlistInput }) => Promise<WaitlistResult>;
beforeEach(() => insert.mockReset());

describe("private waitlist writes", () => {
  it("returns identical success for a duplicate without a second insertion attempt", async () => {
    insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "23505" } });
    const payload = { email: "artist@example.com", name: undefined, role: null, website: "" };
    expect(await insertWaitlistEntry(payload)).toEqual({ status: "created" });
    expect(await insertWaitlistEntry(payload)).toEqual({ status: "created" });
    expect(insert).toHaveBeenCalledTimes(2);
  });
  it("returns success without inserting when the honeypot is filled", async () => {
    expect(await handler({ data: { email: "bot@example.com", website: "filled" } })).toEqual({ status: "created" });
    expect(insert).not.toHaveBeenCalled();
  });
  it("stores null for a blank role and never stores the honeypot", async () => {
    insert.mockResolvedValue({ error: null });
    await handler({ data: { email: "Artist@example.com", role: "", website: "" } });
    expect(insert).toHaveBeenCalledWith({ email: "artist@example.com", name: null, role: null });
  });
  it("rejects invalid roles on the server without inserting", async () => {
    const result = await handler({ data: { email: "artist@example.com", role: "Invalid" as WaitlistInput["role"] } });
    expect(result.status).toBe("invalid");
    expect(insert).not.toHaveBeenCalled();
  });
});