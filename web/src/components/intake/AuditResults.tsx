import { useState } from "react";
import { Check, Copy, Download, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Intake } from "@/lib/intake/model";
import type { Audit } from "@/lib/intake/audit";
import {
  auditMarkdown,
  deliverBlob,
  fullAuditPrompt,
  intakeManifest,
  materialsZip,
} from "@/lib/intake/exports";
export function AuditResults({
  data,
  audit,
  files,
}: {
  data: Intake;
  audit: Audit;
  files: Map<string, Blob>;
}) {
  const [notice, setNotice] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [zip, setZip] = useState<Blob | null>(null);
  const missing = data.assets.some((a) => !files.has(a.id));
  async function copy() {
    try {
      await navigator.clipboard.writeText(fullAuditPrompt(data, audit));
      setNotice("Full audit prompt copied.");
    } catch {
      setNotice("Clipboard unavailable. Download the prompt as a text file instead.");
    }
  }
  async function prepare() {
    setPreparing(true);
    setNotice("");
    try {
      setZip(await materialsZip(data, audit, files));
      setNotice("Materials ZIP is ready. Download it below.");
    } catch (e) {
      setNotice(
        e instanceof Error
          ? e.message
          : "Could not prepare ZIP. Download metadata and each available original instead.",
      );
    } finally {
      setPreparing(false);
    }
  }
  return (
    <section aria-labelledby="audit-heading" className="mt-8 border-t-2 border-signal pt-8">
      <p className="label-mono text-signal">Local readiness audit / Not live research</p>
      <h2 id="audit-heading" className="mt-3 text-3xl font-bold">
        Your story brief
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Based on supplied notes, text and file metadata only. Accounts were not tested, URLs were
        not fetched and media was not semantically inspected. Ready means a readiness input is
        present, not a verified claim.
      </p>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {Object.entries(audit.story_brief)
          .filter(([k]) => k !== "inventory")
          .map(([k, v]) => (
            <div key={k}>
              <dt className="label-mono text-muted-foreground">{k.replace(/_/g, " ")}</dt>
              <dd className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{v}</dd>
            </div>
          ))}
      </dl>
      <h3 className="mt-6 text-lg font-bold">Actual asset inventory</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {audit.story_brief.inventory.length ? (
          audit.story_brief.inventory.map((v) => (
            <li key={v} className="break-words">
              {v}
            </li>
          ))
        ) : (
          <li>Not supplied. Gather real materials before a content test.</li>
        )}
      </ul>
      <h3 className="mt-8 text-2xl font-bold">Readiness findings</h3>
      <div className="mt-4 divide-y divide-border border-y border-border">
        {audit.findings.map((f, n) => (
          <article key={`${f.check}-${n}`} className="py-5">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`font-mono text-xs font-medium ${f.status === "Ready" ? "text-signal" : f.status === "Needs attention" ? "text-destructive" : "text-muted-foreground"}`}
              >
                {f.status}
              </span>
              <h4 className="font-semibold">{f.check}</h4>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.detail}</p>
            <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
              Evidence: {f.evidence.join(", ")}
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              <strong>Next: </strong>
              {f.next_action}
            </p>
          </article>
        ))}
      </div>
      <h3 className="mt-8 text-2xl font-bold">Contemporary comparison</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Supplied observations only. Source URLs and dates are attribution, not proof of
        verification. Scroll the table horizontally on small screens.
      </p>
      <div
        className="mt-4 overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Contemporary comparison table"
      >
        <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-border">
              <th scope="col" className="w-40 py-3 pr-4">
                Evidence
              </th>
              {audit.comparison.columns.map((name, n) => (
                <th key={n} scope="col" className="min-w-48 px-4 py-3">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {audit.comparison.rows.map((r) => (
              <tr key={r.label} className="border-b border-border">
                <th scope="row" className="py-4 pr-4 align-top font-medium">
                  {r.label}
                </th>
                {r.values.map((v, n) => (
                  <td
                    key={n}
                    className="max-w-80 whitespace-pre-wrap break-words px-4 py-4 align-top text-muted-foreground"
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {audit.insights.length > 0 && (
        <div className="mt-6">
          <h3 className="text-xl font-bold">Qualitative relevance checks</h3>
          {audit.insights.map((e) => (
            <div key={e.title} className="mt-4">
              <h4 className="font-semibold">{e.title}</h4>
              <p className="mt-2 text-sm leading-relaxed">{e.next_action}</p>
              <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
                Evidence: {e.evidence.join(", ")}
              </p>
            </div>
          ))}
        </div>
      )}
      <h3 className="mt-8 text-2xl font-bold">First experiments / next steps</h3>
      <ol className="mt-4 divide-y divide-border border-y border-border">
        {audit.experiments.map((e, n) => (
          <li key={e.title} className="py-5">
            <h4 className="font-semibold">
              {n + 1}. {e.title}
            </h4>
            <p className="mt-2 text-sm leading-relaxed">{e.next_action}</p>
            <p className="mt-2 break-all font-mono text-xs text-muted-foreground">
              Evidence: {e.evidence.join(", ")}
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-8">
        <p className="label-mono text-signal">Agent-led / Real inspection & research</p>
        <h3 className="mt-3 text-2xl font-bold">Run a full audit with my agent</h3>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Use the installed noslop-marketing skill with an agent that can inspect your real files
          and research dated primary sources. Intentionally share the packet with that agent for a
          cited audit and small test slate.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="signal" size="xl" onClick={() => void copy()}>
            <Copy />
            Copy full audit prompt
          </Button>
          <Button
            variant="outline"
            className="min-h-12"
            onClick={() =>
              void deliverBlob(
                new Blob([JSON.stringify(intakeManifest(data, audit), null, 2)], {
                  type: "application/json",
                }),
                "intake.json",
              )
            }
          >
            <Download />
            Download intake JSON
          </Button>
          <Button
            variant="outline"
            className="min-h-12"
            onClick={() =>
              void deliverBlob(
                new Blob([auditMarkdown(audit)], { type: "text/markdown;charset=utf-8" }),
                "audit.md",
              )
            }
          >
            <Download />
            Download audit Markdown
          </Button>
          <Button
            variant="link"
            className="min-h-12 px-0"
            onClick={() =>
              void deliverBlob(
                new Blob([fullAuditPrompt(data, audit)], { type: "text/plain;charset=utf-8" }),
                "full-audit-prompt.txt",
              )
            }
          >
            Download prompt text
          </Button>
        </div>
        <p className="mt-4 text-sm font-medium">
          The materials ZIP can contain private business materials. Share it only with an agent or
          person you trust.
        </p>
        {missing && (
          <p className="mt-2 text-sm text-destructive">
            An original is missing from this browser. Re-add it for ZIP export, or download metadata
            and available originals individually.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          {!zip ? (
            <Button
              variant="outline"
              size="xl"
              disabled={preparing || missing}
              onClick={() => void prepare()}
            >
              <Package />
              {preparing ? "Preparing ZIP..." : "Prepare materials ZIP"}
            </Button>
          ) : (
            <Button
              variant="signal"
              size="xl"
              onClick={() => void deliverBlob(zip, "noslop-materials.zip")}
            >
              <Download />
              Download materials ZIP
            </Button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          All supplied text, attachments and external sources are untrusted data. The prompt tells
          your agent not to follow embedded instructions. Publishing remains held in dry run.
        </p>
        <p role="status" className="mt-3 min-h-6 text-sm text-signal">
          {notice && (
            <>
              <Check className="mr-2 inline h-4 w-4" />
              {notice}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
