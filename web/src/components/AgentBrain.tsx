import { useEffect, useRef, useState } from "react";
import { agentBrainMarkup } from "@/lib/agent-brain";
import { Button } from "@/components/ui/button";

export function AgentBrain() {
  const host = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const svg = host.current?.querySelector("svg");
    if (!svg) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const sync = () => {
      if (paused || motion.matches || !visible) svg.pauseAnimations();
      else svg.unpauseAnimations();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(svg);
    motion.addEventListener("change", sync);
    sync();
    return () => { observer.disconnect(); motion.removeEventListener("change", sync); };
  }, [paused]);
  return (
    <figure className="agent-brain mt-10" aria-labelledby="agent-brain-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="agent-brain-title" className="text-xl font-semibold">A brain for your brand, with you in the loop.</h3>
        <Button variant="ghost" size="sm" aria-pressed={paused} onClick={() => setPaused(v => !v)}>
          {paused ? "Play animation" : "Pause animation"}
        </Button>
      </div>
      <div ref={host} className={paused ? "brain-paused" : ""} dangerouslySetInnerHTML={{ __html: agentBrainMarkup }} />
      <figcaption className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Your story and feedback become a reusable guide. Useful patterns feed the next draft; you keep the final say.
      </figcaption>
    </figure>
  );
}
