import { useState } from "react";
import { Lock, FileImage, Mic, Film } from "lucide-react";
import { Button } from "@/components/ui/button";

const PLATFORMS = ["Instagram", "TikTok", "YouTube Shorts"] as const;
type Decision = "yes" | "change" | "no" | null;
const MESSAGES = {
  yes: "Yes. Ready to ship.",
  change: "Sent back for changes. It needs a new Yes.",
  no: "Dropped. Nothing posts.",
};

export function ReviewPreviewCard() {
  const [decision, setDecision] = useState<Decision>(null);
  return (
    <figure aria-label="Review package demo" className="mx-auto w-full max-w-xl">
      <div
        className={`overflow-hidden rounded-lg border-2 bg-card shadow-sm ${decision === "yes" ? "border-signal" : "border-border"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-4 py-3">
          <span className="font-mono text-xs text-muted-foreground">
            Fictional sample · Review demo
          </span>
          <span className="font-mono text-xs text-signal">Practice mode: nothing sends</span>
        </div>
        <div className="grid gap-5 p-4 sm:grid-cols-[160px_1fr] sm:p-5 xl:grid-cols-[180px_1fr]">
          <div className="mx-auto flex aspect-[9/16] w-full max-w-[180px] flex-col items-center justify-center gap-6 rounded-md border border-dashed border-signal-border bg-signal-soft px-4 text-center sm:mx-0">
            <div className="flex items-center gap-3 text-signal" aria-hidden="true">
              <Film className="h-6 w-6" />
              <FileImage className="h-6 w-6" />
              <Mic className="h-6 w-6" />
            </div>
            <p className="text-lg font-semibold leading-snug">Your clip, photo or voice note</p>
            <span className="font-mono text-xs text-muted-foreground">Your real material</span>
          </div>
          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-5">
              <div>
                <p className="label-mono text-muted-foreground">Caption</p>
                <p className="mt-2 font-mono text-xs text-signal">
                  Fictional sample copy
                </p>
                <p className="mt-2 text-lg leading-relaxed">
                  Here is what we are making this week.
                </p>
              </div>
              <div>
                <p className="label-mono text-muted-foreground">Platforms</p>
                <ul className="mt-2 flex flex-wrap gap-2" aria-label="Target platforms">
                  {PLATFORMS.map((platform) => (
                    <li
                      key={platform}
                      className="rounded border border-border bg-surface-subtle px-2 py-1 font-mono text-xs"
                    >
                      {platform}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="label-mono text-muted-foreground">Timing</p>
                <p className="mt-2 text-sm">You choose before approving.</p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2">
            <Button variant="signal" size="xl" onClick={() => setDecision("yes")}>
              Yes
            </Button>
            <Button variant="amber" size="xl" onClick={() => setDecision("change")}>
              Change
            </Button>
            <Button variant="neutralAction" size="xl" onClick={() => setDecision("no")}>
              No
            </Button>
          </div>
        </div>
      </div>
      <figcaption className="mt-2 flex min-h-11 flex-wrap items-center justify-center gap-x-2 font-mono text-xs text-muted-foreground">
        <span className="w-full text-center">
          Fictional practice only. No material is uploaded or shared.
        </span>
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span role="status" aria-live="polite">
          {decision ? MESSAGES[decision] : "Change a word and it needs a new Yes."}
        </span>
        <Button
          variant="link"
          className="min-h-11 px-2 text-xs text-muted-foreground"
          onClick={() => setDecision(null)}
        >
          Reset
        </Button>
      </figcaption>
    </figure>
  );
}
