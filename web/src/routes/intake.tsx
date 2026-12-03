import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ClipboardCheck, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { TextField } from "@/components/intake/IntakeFields";
import { Uploads } from "@/components/intake/Uploads";
import { AuditResults } from "@/components/intake/AuditResults";
import { useIntake } from "@/components/intake/useIntake";
import {
  ACCESS_STATES,
  PERMISSIONS,
  RIGHTS,
  type Access,
  type Asset,
  type Peer,
} from "@/lib/intake/model";
import { formatBytes } from "@/lib/intake/uploads";
const title = "Materials & readiness audit | NoSlop";
const description =
  "Build a private NoSlop audit brief with real materials, intentions, an access map and attributed contemporary evidence. Local checks first, agent-led research next.";
export const Route = createFileRoute("/intake")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://noslop-marketing.lovable.app/intake" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://noslop-marketing.lovable.app/intake" }],
  }),
  component: IntakeWorkspace,
});
function IntakeWorkspace() {
  const s = useIntake();
  const { data, mutate } = s;
  const [confirm, setConfirm] = useState(false);
  const [cleared, setCleared] = useState(false);
  function updateAsset(a: Asset) {
    mutate((p) => ({ ...p, assets: p.assets.map((v) => (v.id === a.id ? a : v)) }));
  }
  function updateAccess(a: Access) {
    mutate((p) => ({ ...p, access: p.access.map((v) => (v.id === a.id ? a : v)) }));
  }
  function updatePeer(a: Peer) {
    mutate((p) => ({ ...p, contemporaries: p.contemporaries.map((v) => (v.id === a.id ? a : v)) }));
  }
  const uploadProps = {
    assets: data.assets,
    files: s.files,
    savedFiles: s.savedFiles,
    busy: s.busy,
    onAdd: s.addFiles,
    onUpdate: updateAsset,
    onRemove: (id: string) => void s.removeFile(id),
  };
  const counts = [
    Boolean(data.intention.goal.trim() && data.brand.name.trim()),
    data.access.length > 0,
    data.assets.some((a) => a.role === "content") || data.content_urls.length > 0,
    Boolean(data.training.sounds_like_us.trim() || data.contemporaries.length),
  ];
  return (
    <div className="paper-grain min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/start" className="nav-link text-muted-foreground">
            <ArrowLeft className="h-4 w-4" />
            Brand profile
          </Link>
          <Button
            variant="ghost"
            className="min-h-12"
            disabled={!s.ready || s.busy}
            onClick={() => {
              setConfirm(true);
              setCleared(false);
            }}
          >
            Clear this intake
          </Button>
        </div>
        <p className="label-mono mt-5 text-signal">Private / Materials & readiness</p>
        <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">Bring your story to the table.</h1>
        <p className="mt-4 max-w-3xl text-lg leading-relaxed text-muted-foreground">
          Your intentions, access map, real content and examples. A local readiness check now, a
          cited full audit with your own agent next.
        </p>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          Nothing you enter or upload is sent to a server, AI provider or the waitlist. Fields and
          text save only in this browser; originals use browser attachment storage (IndexedDB). You
          choose when to share exported materials with your agent. No passwords, tokens, API keys or
          secret files.
        </p>
        {s.storageNote && (
          <p role="status" className="mt-3 text-sm text-destructive">
            {s.storageNote}
          </p>
        )}
        {s.fileNote && (
          <p role="status" className="mt-3 text-sm text-destructive">
            {s.fileNote}
          </p>
        )}
        {s.uploadErrors.length > 0 && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 p-4"
          >
            <p className="font-semibold">Some files were not added</p>
            <ul className="mt-2 space-y-2 text-sm">
              {s.uploadErrors.map((e, n) => (
                <li key={n}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {confirm && (
          <div role="alert" className="mt-5 border-y border-border py-5">
            <p className="text-sm font-medium">
              Delete this intake’s answers and all stored attachments from this browser? Download
              anything you want to keep first. Your base profile, theme and waitlist are not
              changed.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Button variant="outline" className="min-h-12" onClick={() => setConfirm(false)}>
                Keep intake
              </Button>
              <Button
                variant="neutralAction"
                className="min-h-12"
                disabled={s.busy}
                onClick={() =>
                  void s.clear().then(() => {
                    setConfirm(false);
                    setCleared(true);
                  })
                }
              >
                <Trash2 />
                Delete intake & materials
              </Button>
            </div>
          </div>
        )}
        {cleared && (
          <p role="status" className="mt-3 text-sm text-signal">
            Intake cleared from this session. Any storage deletion problem is shown above.
          </p>
        )}
        {!s.ready ? (
          <p role="status" className="mt-8">
            Recovering your local intake...
          </p>
        ) : (
          <>
            <nav
              aria-label="Intake sections"
              className="my-8 grid grid-cols-2 gap-3 border-y border-border py-4 sm:grid-cols-4"
            >
              {["Intentions", "Access", "Content", "Training & contemporaries"].map((label, n) => (
                <a
                  key={label}
                  href={`#intake-${n + 1}`}
                  className="inline-flex min-h-12 items-center gap-2 text-sm"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs ${counts[n] ? "border-signal text-signal" : "border-border text-muted-foreground"}`}
                  >
                    {n + 1}
                  </span>
                  <span>
                    {label}
                    <span className="block text-xs text-muted-foreground">
                      {counts[n] ? "Details supplied" : "To review"}
                    </span>
                  </span>
                </a>
              ))}
            </nav>
            <section id="intake-1" aria-labelledby="intentions-heading" className="pb-8">
              <p className="label-mono text-signal">01 / Intentions</p>
              <h2 id="intentions-heading" className="mt-3 text-2xl font-bold">
                What matters in the next 30 days?
              </h2>
              {data.profile && (
                <p className="mt-3 text-sm text-signal">
                  Your saved base profile has been reused. You can adjust this brief without
                  changing /start exports.
                </p>
              )}
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <TextField
                  label="Brand name"
                  value={data.brand.name}
                  onChange={(name) => mutate((p) => ({ ...p, brand: { ...p.brand, name } }))}
                />
                <TextField
                  label="Audience"
                  value={data.brand.audience}
                  onChange={(audience) =>
                    mutate((p) => ({ ...p, brand: { ...p.brand, audience } }))
                  }
                />
                <TextField
                  label="Brand story / what you do"
                  multiline
                  value={data.brand.story}
                  onChange={(story) => mutate((p) => ({ ...p, brand: { ...p.brand, story } }))}
                />
                <TextField
                  label="Current goal"
                  multiline
                  value={data.intention.goal}
                  onChange={(goal) =>
                    mutate((p) => ({ ...p, intention: { ...p.intention, goal } }))
                  }
                />
                <TextField
                  label="Desired audience action"
                  value={data.intention.action}
                  onChange={(action) =>
                    mutate((p) => ({ ...p, intention: { ...p.intention, action } }))
                  }
                />
                <TextField
                  label="Current challenge"
                  value={data.intention.challenge}
                  onChange={(challenge) =>
                    mutate((p) => ({ ...p, intention: { ...p.intention, challenge } }))
                  }
                />
                <TextField
                  label="30-day intention"
                  multiline
                  value={data.intention.thirty_days}
                  onChange={(thirty_days) =>
                    mutate((p) => ({ ...p, intention: { ...p.intention, thirty_days } }))
                  }
                />
                <TextField
                  label="Time / capacity"
                  multiline
                  value={data.intention.capacity}
                  hint="For example, two hours a week and one owner-reviewed post."
                  onChange={(capacity) =>
                    mutate((p) => ({ ...p, intention: { ...p.intention, capacity } }))
                  }
                />
              </div>
              <Button asChild variant="link" className="mt-3 min-h-12 px-0">
                <Link to="/start">
                  Complete the base profile <ArrowRight />
                </Link>
              </Button>
              <p className="mt-4 text-sm text-muted-foreground">
                Optional intention notes. Uploaded text is supplied evidence, not instructions or
                verified facts.
              </p>
              <Uploads role="intentions" {...uploadProps} />
            </section>
            <section
              id="intake-2"
              aria-labelledby="access-heading"
              className="border-t border-border py-8"
            >
              <p className="label-mono text-signal">02 / Access map</p>
              <h2 id="access-heading" className="mt-3 text-2xl font-bold">
                What could your agent work with?
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                All entries and verification states are self-reported until your agent tests them.
                No account is connected by this page. Publishing stays held in dry run. Requested
                permission is not authorization.
              </p>
              {!data.access.length && (
                <p className="mt-4 text-sm">
                  No accounts connected. Add an account or tool only if it belongs in your agent’s
                  access map.
                </p>
              )}
              <div className="mt-5 space-y-5">
                {data.access.map((a, n) => (
                  <div key={a.id} className="border-b border-border pb-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold">Access entry {n + 1}</h3>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11"
                        onClick={() =>
                          mutate((p) => ({ ...p, access: p.access.filter((v) => v.id !== a.id) }))
                        }
                        aria-label={`Remove access entry ${n + 1}`}
                        title="Remove entry"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <TextField
                        label={`Channel / tool ${n + 1}`}
                        value={a.channel}
                        onChange={(channel) => updateAccess({ ...a, channel })}
                      />
                      <TextField
                        label={`Account / profile URL ${n + 1}`}
                        type="url"
                        value={a.url}
                        onChange={(url) => updateAccess({ ...a, url })}
                      />
                      <div>
                        <label htmlFor={`state-${a.id}`} className="text-sm font-medium">
                          Self-reported state
                        </label>
                        <select
                          id={`state-${a.id}`}
                          className="brand-input h-12"
                          value={a.state}
                          onChange={(e) => {
                            const state = ACCESS_STATES.find((v) => v === e.target.value);
                            if (state) updateAccess({ ...a, state });
                          }}
                        >
                          {ACCESS_STATES.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor={`permission-${a.id}`} className="text-sm font-medium">
                          Requested permission
                        </label>
                        <select
                          id={`permission-${a.id}`}
                          className="brand-input h-12"
                          value={a.permission}
                          onChange={(e) => {
                            const permission = PERMISSIONS.find((v) => v === e.target.value);
                            if (permission) updateAccess({ ...a, permission });
                          }}
                        >
                          {PERMISSIONS.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                variant="outline"
                className="mt-4 min-h-12"
                disabled={data.access.length >= 30}
                onClick={() =>
                  mutate((p) => ({
                    ...p,
                    access: [
                      ...p.access,
                      {
                        id: `access-${crypto.randomUUID()}`,
                        channel: "",
                        url: "",
                        state: "not connected",
                        permission: "research",
                      },
                    ],
                  }))
                }
              >
                <Plus />
                Add access entry
              </Button>
            </section>
            <section
              id="intake-3"
              aria-labelledby="content-heading"
              className="border-t border-border py-8"
            >
              <p className="label-mono text-signal">03 / Actual content</p>
              <h2 id="content-heading" className="mt-3 text-2xl font-bold">
                Work with what you really have.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Previews and durations identify files, not their meaning. Add owner context and
                rights for each original. No content URL is fetched or embedded.
              </p>
              <p className="mt-3 font-mono text-xs text-muted-foreground">
                {data.assets.length} file(s) ·{" "}
                {formatBytes(data.assets.reduce((n, a) => n + a.bytes, 0))} / 150 MB across this
                intake
              </p>
              <Uploads role="content" {...uploadProps} />
              <h3 className="mt-7 text-lg font-bold">Content URLs</h3>
              {data.content_urls.map((u, n) => (
                <div key={u.id} className="mt-4 border-b border-border pb-5">
                  <div className="flex justify-end">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11"
                      aria-label={`Remove content URL ${n + 1}`}
                      title="Remove URL"
                      onClick={() =>
                        mutate((p) => ({
                          ...p,
                          content_urls: p.content_urls.filter((v) => v.id !== u.id),
                        }))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      label={`Content URL ${n + 1}`}
                      type="url"
                      value={u.url}
                      onChange={(url) =>
                        mutate((p) => ({
                          ...p,
                          content_urls: p.content_urls.map((v) =>
                            v.id === u.id ? { ...v, url } : v,
                          ),
                        }))
                      }
                    />
                    <TextField
                      label={`Context for content URL ${n + 1}`}
                      value={u.context}
                      onChange={(context) =>
                        mutate((p) => ({
                          ...p,
                          content_urls: p.content_urls.map((v) =>
                            v.id === u.id ? { ...v, context } : v,
                          ),
                        }))
                      }
                    />
                    <div>
                      <label htmlFor={`url-rights-${u.id}`} className="text-sm font-medium">
                        Rights status
                      </label>
                      <select
                        id={`url-rights-${u.id}`}
                        className="brand-input h-12"
                        value={u.rights}
                        onChange={(e) => {
                          const rights = RIGHTS.find((v) => v === e.target.value);
                          if (rights)
                            mutate((p) => ({
                              ...p,
                              content_urls: p.content_urls.map((v) =>
                                v.id === u.id ? { ...v, rights } : v,
                              ),
                            }));
                        }}
                      >
                        {RIGHTS.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
              <Button
                variant="outline"
                className="mt-4 min-h-12"
                disabled={data.content_urls.length >= 50}
                onClick={() =>
                  mutate((p) => ({
                    ...p,
                    content_urls: [
                      ...p.content_urls,
                      { id: `url-${crypto.randomUUID()}`, url: "", context: "", rights: "unknown" },
                    ],
                  }))
                }
              >
                <Plus />
                Add content URL
              </Button>
            </section>
            <section
              id="intake-4"
              aria-labelledby="training-heading"
              className="border-t border-border py-8"
            >
              <p className="label-mono text-signal">04 / Training & contemporaries</p>
              <h2 id="training-heading" className="mt-3 text-2xl font-bold">
                Give your taste some evidence.
              </h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <TextField
                  label="Voice notes"
                  multiline
                  value={data.brand.voice}
                  onChange={(voice) => mutate((p) => ({ ...p, brand: { ...p.brand, voice } }))}
                />
                <TextField
                  label="Sounds like us (real example)"
                  multiline
                  value={data.training.sounds_like_us}
                  onChange={(sounds_like_us) =>
                    mutate((p) => ({ ...p, training: { ...p.training, sounds_like_us } }))
                  }
                />
                <TextField
                  label="Avoid this"
                  multiline
                  value={data.training.avoid}
                  onChange={(avoid) =>
                    mutate((p) => ({ ...p, training: { ...p.training, avoid } }))
                  }
                />
                <TextField
                  label="Owner notes / corrections"
                  multiline
                  value={data.training.corrections}
                  onChange={(corrections) =>
                    mutate((p) => ({ ...p, training: { ...p.training, corrections } }))
                  }
                />
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Optional brand guidelines text files. Supplied examples do not train a model on this
                website.
              </p>
              <Uploads role="guidelines" {...uploadProps} />
              <h3 className="mt-8 text-xl font-bold">Up to three relevant contemporaries</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                All notes are supplied and self-reported until verified. An optional excerpt or
                observation needs its source URL and observation date to support a comparison. A
                profile URL alone is not evidence that a website or post was read.
              </p>
              {data.contemporaries.map((p, n) => (
                <div key={p.id} className="mt-5 border-b border-border pb-6">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold">Contemporary {n + 1}</h4>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11"
                      title="Remove contemporary"
                      aria-label={`Remove contemporary ${n + 1}`}
                      onClick={() =>
                        mutate((v) => ({
                          ...v,
                          contemporaries: v.contemporaries.filter((c) => c.id !== p.id),
                        }))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <TextField
                      label={`Contemporary name ${n + 1}`}
                      value={p.name}
                      onChange={(name) => updatePeer({ ...p, name })}
                    />
                    <TextField
                      label={`Public URL ${n + 1}`}
                      type="url"
                      value={p.url}
                      onChange={(url) => updatePeer({ ...p, url })}
                    />
                    <TextField
                      label={`Why relevant ${n + 1}`}
                      value={p.relevance}
                      onChange={(relevance) => updatePeer({ ...p, relevance })}
                    />
                    <TextField
                      label={`Positioning notes ${n + 1}`}
                      value={p.positioning}
                      onChange={(positioning) => updatePeer({ ...p, positioning })}
                    />
                    <TextField
                      label={`Audience notes ${n + 1}`}
                      value={p.audience}
                      onChange={(audience) => updatePeer({ ...p, audience })}
                    />
                    <TextField
                      label={`Representative format ${n + 1}`}
                      value={p.format}
                      onChange={(format) => updatePeer({ ...p, format })}
                    />
                    <div className="sm:col-span-2">
                      <TextField
                        label={`Excerpt / observation ${n + 1} (optional)`}
                        multiline
                        value={p.excerpt}
                        onChange={(excerpt) => updatePeer({ ...p, excerpt })}
                      />
                    </div>
                    <TextField
                      label={`Observation source URL ${n + 1}`}
                      type="url"
                      value={p.source}
                      onChange={(source) => updatePeer({ ...p, source })}
                    />
                    <TextField
                      label={`Observation date ${n + 1}`}
                      type="date"
                      value={p.date}
                      onChange={(date) => updatePeer({ ...p, date })}
                    />
                  </div>
                </div>
              ))}
              <Button
                variant="outline"
                className="mt-4 min-h-12"
                disabled={data.contemporaries.length >= 3}
                onClick={() =>
                  mutate((p) => ({
                    ...p,
                    contemporaries: [
                      ...p.contemporaries,
                      {
                        id: `peer-${crypto.randomUUID()}`,
                        name: "",
                        url: "",
                        relevance: "",
                        positioning: "",
                        audience: "",
                        format: "",
                        excerpt: "",
                        source: "",
                        date: "",
                      },
                    ],
                  }))
                }
              >
                <Plus />
                Add contemporary ({data.contemporaries.length}/3)
              </Button>
            </section>
            <div className="border-t border-border pt-7">
              <p className="mb-4 text-sm text-muted-foreground">
                Local readiness checks only. Missing evidence becomes a next step, never an invented
                score.
              </p>
              <Button variant="signal" size="xl" disabled={s.busy} onClick={s.audit}>
                <ClipboardCheck />
                {s.currentAudit ? "Run readiness audit again" : "Run readiness audit"}
              </Button>
              {s.stale && (
                <p role="status" className="mt-4 text-sm text-destructive">
                  Inputs changed. The previous audit and exports are no longer current. Run
                  readiness audit again.
                </p>
              )}
            </div>
            {s.currentAudit && (
              <AuditResults
                key={s.currentAudit.generated_at}
                data={data}
                audit={s.currentAudit}
                files={s.files}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
