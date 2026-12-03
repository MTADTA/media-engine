import { createServerFn } from "@tanstack/react-start";
import { waitlistSchema, type WaitlistInput, type WaitlistResult } from "./waitlist.schema";

export const joinWaitlist = createServerFn({ method: "POST" })
  .inputValidator((input: WaitlistInput) => input)
  .handler(async ({ data }): Promise<WaitlistResult> => {
    const parsed = waitlistSchema.safeParse(data);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<"email" | "name" | "role", string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "email" || key === "name" || key === "role") && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      return { status: "invalid", fieldErrors };
    }

    if (parsed.data.website) return { status: "created" };

    const { insertWaitlistEntry } = await import("./waitlist.server");
    return insertWaitlistEntry(parsed.data);
  });