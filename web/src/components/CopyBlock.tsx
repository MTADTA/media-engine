import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied.");
    } catch {
      setStatus("Copy unavailable. Select the text below to copy it.");
    }
  }
  return (
    <div className="my-4 overflow-hidden rounded-md border border-border bg-surface-subtle">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <span className="label-mono">{label}</span>
        <Button variant="ghost" className="min-h-11" onClick={copy} aria-label={`Copy ${label}`}>
          {status === "Copied." ? <Check /> : <Copy />}Copy
        </Button>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed">
        {text}
      </pre>
      <p role="status" className="px-4 text-xs text-muted-foreground">
        {status}
      </p>
    </div>
  );
}
