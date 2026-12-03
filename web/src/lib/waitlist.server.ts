import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { WaitlistPayload, WaitlistResult } from "./waitlist.schema";

export async function insertWaitlistEntry(payload: WaitlistPayload): Promise<WaitlistResult> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const normalizedName = payload.name ?? null;

  const { error } = await supabaseAdmin.from("waitlist").insert({
    email: normalizedEmail,
    name: normalizedName,
    role: payload.role ?? null,
  });

  if (!error) {
    return { status: "created" };
  }

  if (error.code === "23505") {
    return { status: "created" };
  }

  console.error("[waitlist] Failed to save waitlist signup", { code: error.code });
  return {
    status: "error",
    message: "We could not save your spot right now. Please try again in a moment.",
  };
}