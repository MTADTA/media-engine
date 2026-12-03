import { peerHasEvidence, quote, safePublicUrl, validObservationDate, type Intake } from "./model";
export type Finding = {
  check: string;
  status: "Ready" | "Needs attention" | "Unverified";
  evidence: string[];
  detail: string;
  next_action: string;
};
export type Experiment = { title: string; evidence: string[]; next_action: string };
export interface Audit {
  kind: "local_readiness";
  generated_at: string;
  story_brief: {
    brand: string;
    intention: string;
    audience_action: string;
    voice: string;
    inventory: string[];
  };
  findings: Finding[];
  comparison: { columns: string[]; rows: { label: string; values: string[] }[] };
  insights: Experiment[];
  experiments: Experiment[];
  publishing: "held_dry_run";
}
export function runAudit(i: Intake, generatedAt: string): Audit {
  const findings: Finding[] = [];
  const add = (
    check: string,
    status: Finding["status"],
    evidence: string[],
    detail: string,
    next_action: string,
  ) => findings.push({ check, status, evidence, detail, next_action });
  const action = i.intention.action.trim() || i.brand.action.trim();
  add(
    "Goal & desired action",
    i.intention.goal.trim() && action ? "Ready" : "Needs attention",
    ["intention.goal", "intention.action", "brand.action"],
    `Goal: ${quote(i.intention.goal)}. Action: ${quote(action)}.`,
    i.intention.goal.trim() && action
      ? "Agree how to observe the desired action before testing."
      : "Write a current goal and one audience action.",
  );
  add(
    "Brand context",
    i.brand.name.trim() && i.brand.audience.trim() && i.brand.story.trim()
      ? "Ready"
      : "Needs attention",
    ["brand.name", "brand.audience", "brand.story"],
    `Brand: ${quote(i.brand.name)}. Audience: ${quote(i.brand.audience)}. Story: ${quote(i.brand.story)}.`,
    "Confirm the brand story and intended audience with the owner.",
  );
  const content = i.assets.filter((a) => a.role === "content");
  add(
    "Content supply",
    content.length ? "Ready" : "Needs attention",
    content.length ? content.map((a) => a.id) : ["assets", "content_urls"],
    `${content.length} uploaded content file(s); ${i.content_urls.length} supplied URL(s). URLs have not been fetched.`,
    content.length
      ? "Ask your agent to inspect the originals and select usable moments."
      : "Gather a real photo, clip, voice note or text draft; links alone do not establish usable supply.",
  );
  for (const a of i.assets) {
    add(
      `Rights: ${a.original_filename}`,
      ["owned", "licensed"].includes(a.rights) ? "Unverified" : "Needs attention",
      [`${a.id}.rights`, `${a.id}.context`],
      `Owner reports ${a.rights}. ${quote(a.context)}.`,
      ["owned", "licensed"].includes(a.rights)
        ? "Confirm rights, consent and any license conditions before use."
        : "Establish permission and document the allowed uses before testing.",
    );
    if (a.inspection_status === "metadata_only_not_inspected")
      add(
        `Media inspection: ${a.original_filename}`,
        "Unverified",
        [a.id],
        `Only filename, MIME, bytes and optional duration were read. Media content was not semantically inspected.`,
        "Have your agent inspect the actual media; do not infer its subjects or quality from metadata.",
      );
  }
  for (const u of i.content_urls)
    add(
      "Content URL & rights",
      safePublicUrl(u.url) && ["owned", "licensed"].includes(u.rights)
        ? "Unverified"
        : "Needs attention",
      [u.id],
      `URL: ${quote(u.url)}. Owner reports ${u.rights}. No content fetched.`,
      "Verify the public URL, inspect the content and confirm rights.",
    );
  const guidelines = i.assets.filter((a) => a.role === "guidelines");
  add(
    "Voice example",
    i.training.sounds_like_us.trim() ? "Ready" : "Needs attention",
    ["training.sounds_like_us", "brand.voice", ...guidelines.map((a) => a.id)],
    `Example: ${quote(i.training.sounds_like_us)}. Voice notes: ${quote(i.brand.voice)}. ${guidelines.length} guidelines file(s) supplied.`,
    i.training.sounds_like_us.trim()
      ? "Confirm this is an approved voice example; apply avoid notes and owner corrections."
      : "Supply a real approved sentence or excerpt that sounds like the brand. Guidelines and labels alone are not a voice example.",
  );
  add(
    "Capacity",
    i.intention.capacity.trim() ? "Ready" : "Needs attention",
    ["intention.capacity"],
    quote(i.intention.capacity),
    i.intention.capacity.trim()
      ? "Check the proposed test fits this owner-reported capacity."
      : "State the time or posts you can realistically review in the next 30 days.",
  );
  if (!i.access.length)
    add(
      "Access verification",
      "Unverified",
      ["access"],
      "No accounts are connected or verified here.",
      "Map the tools your agent may use, then have it test the minimum necessary access.",
    );
  for (const a of i.access)
    add(
      `Access: ${a.channel || "Unnamed tool"}`,
      a.channel.trim() && safePublicUrl(a.url) ? "Unverified" : "Needs attention",
      [a.id],
      `Owner reports “${a.state}” with requested permission “${a.permission}”. This is not a tested connection. URL: ${quote(a.url)}.`,
      "Agent must test the exact account and scope without exposing credentials. Keep publishing held; requested permission is not authorization.",
    );
  if (!i.contemporaries.length)
    add(
      "Contemporary evidence",
      "Unverified",
      ["contemporaries"],
      "No contemporary sources or observations supplied.",
      "Research up to three relevant public contemporaries using dated primary sources.",
    );
  for (const p of i.contemporaries)
    add(
      `Comparison evidence: ${p.name || "Unnamed contemporary"}`,
      peerHasEvidence(p) ? "Unverified" : "Needs attention",
      [`${p.id}.excerpt`, `${p.id}.source`, `${p.id}.date`, `${p.id}.url`],
      peerHasEvidence(p)
        ? `Supplied observation: “${quote(p.excerpt)}”. Source: ${p.source}; date: ${p.date}. Not independently verified.`
        : `Evidence incomplete. A URL or positioning note alone does not mean the site or posts were read. ${p.source && !safePublicUrl(p.source) ? "Use a public http(s) source without credentials." : ""} ${p.date && !validObservationDate(p.date) ? "Use a valid observation date, not a future date." : ""}`,
      "Agent should read the dated primary source, verify the observation and cite it; retain supplied attribution.",
    );
  const rows = [
    {
      label: "Story / positioning",
      values: [
        quote(i.brand.story),
        ...i.contemporaries.map(
          (p) => `${quote(p.positioning)} [${p.id}.positioning; self-reported]`,
        ),
      ],
    },
    {
      label: "Audience / action",
      values: [
        `${quote(i.brand.audience)} / ${quote(action)} [brand.audience; intention.action]`,
        ...i.contemporaries.map(
          (p) => `${quote(p.audience)} [${p.id}.audience; action not supplied]`,
        ),
      ],
    },
    {
      label: "Voice example / observation",
      values: [
        `${quote(i.training.sounds_like_us)} [training.sounds_like_us]`,
        ...i.contemporaries.map(
          (p) => `${quote(p.excerpt)} [${p.id}.excerpt; supplied observation, not verified voice]`,
        ),
      ],
    },
    {
      label: "Formats",
      values: [
        content.length
          ? content
              .map((a) => `${a.original_filename}: ${a.mime} [${a.id}; metadata only]`)
              .join("\n")
          : "Not supplied",
        ...i.contemporaries.map((p) => `${quote(p.format)} [${p.id}.format; self-reported]`),
      ],
    },
    {
      label: "Source / date",
      values: [
        "Owner-supplied intake; no independent verification date",
        ...i.contemporaries.map(
          (p) => `${quote(p.source)} / ${quote(p.date)} [${p.id}.source; ${p.id}.date]`,
        ),
      ],
    },
    {
      label: "Evidence status",
      values: [
        "Owner supplied. Media not semantically inspected. Access not tested.",
        ...i.contemporaries.map((p) =>
          peerHasEvidence(p)
            ? "Dated observation supplied. Not verified."
            : "Insufficient evidence. Not verified.",
        ),
      ],
    },
  ];
  const insights: Experiment[] = i.contemporaries
    .filter(peerHasEvidence)
    .map((p) => ({
      title: `Relevance check: ${p.name || "contemporary"}`,
      evidence: [
        "intention.goal",
        `${p.id}.relevance`,
        `${p.id}.excerpt`,
        `${p.id}.source`,
        `${p.id}.date`,
      ],
      next_action: `For your goal “${quote(i.intention.goal, 120)}”, review the supplied observation “${quote(p.excerpt, 160)}”. Owner relevance note: “${quote(p.relevance, 120)}”. Establish whether that approach fits your audience before borrowing a format, never a personal story.`,
    }));
  const experiments: Experiment[] = [];
  const eligible = content.find((a) => ["owned", "licensed"].includes(a.rights));
  if (!i.intention.goal.trim() || !action || !i.brand.audience.trim())
    experiments.push({
      title: "Define one observable outcome first",
      evidence: ["intention.goal", "intention.action", "brand.audience"],
      next_action: "Complete the goal, audience and desired action before choosing a content test.",
    });
  else if (!eligible)
    experiments.push({
      title: "Gather one usable, rights-cleared asset",
      evidence: content.length ? content.map((a) => `${a.id}.rights`) : ["assets"],
      next_action: `Collect a real asset relevant to “${quote(i.intention.goal, 140)}” and record ownership or permission. No imaginary footage or performance prediction.`,
    });
  else if (!i.training.sounds_like_us.trim())
    experiments.push({
      title: "Choose an approved voice example",
      evidence: ["training.sounds_like_us", eligible.id],
      next_action: "Supply one real approved example before drafting from the uploaded asset.",
    });
  else {
    experiments.push({
      title: "Prepare one owner-reviewed asset test",
      evidence: [
        "intention.goal",
        "intention.action",
        "training.sounds_like_us",
        eligible.id,
        `${eligible.id}.rights`,
      ],
      next_action: `Have the agent inspect “${eligible.original_filename}”, confirm rights and prepare one draft in the supplied voice for “${quote(action, 140)}”. Review the exact package before any sharing. Compare qualified actions at the same age against your own baseline; record actual results. The file’s subject has not been inferred.`,
    });
    const p = i.contemporaries.find(peerHasEvidence);
    if (p?.format.trim())
      experiments.push({
        title: "Test a relevant format, not someone else’s story",
        evidence: [
          eligible.id,
          `${p.id}.format`,
          `${p.id}.excerpt`,
          `${p.id}.source`,
          `${p.id}.date`,
        ],
        next_action: `After verifying the supplied “${quote(p.format, 100)}” format and observation for ${p.name}, adapt the format to your own real asset. Change one variable, keep the desired action consistent, and decide repeat, revise or retire from actual results.`,
      });
  }
  if (!i.contemporaries.some(peerHasEvidence))
    experiments.push({
      title: "Gather dated contemporary evidence",
      evidence: ["contemporaries"],
      next_action:
        "Ask the agent to read a relevant public primary source and record an attributed observation and date before making comparisons.",
    });
  return {
    kind: "local_readiness",
    generated_at: generatedAt,
    story_brief: {
      brand: quote(i.brand.name),
      intention: `${quote(i.intention.goal)}. 30 days: ${quote(i.intention.thirty_days)}. Challenge: ${quote(i.intention.challenge)}`,
      audience_action: `${quote(i.brand.audience)} → ${quote(action)}`,
      voice: quote(i.brand.voice),
      inventory: i.assets.map(
        (a) =>
          `${a.original_filename} (${a.role}, ${a.mime}, ${a.bytes} bytes; ${a.inspection_status}) [${a.id}]`,
      ),
    },
    findings,
    comparison: {
      columns: [
        i.brand.name.trim() || "Your brand",
        ...i.contemporaries.map((p) => p.name.trim() || "Unnamed contemporary"),
      ],
      rows,
    },
    insights,
    experiments: experiments.slice(0, 3),
    publishing: "held_dry_run",
  };
}
