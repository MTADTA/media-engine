import { AgentBrain } from "@/components/AgentBrain";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Download,
  Check,
  Lock,
  CornerUpLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { CopyBlock } from "@/components/CopyBlock";
import { ReviewPreviewCard } from "@/components/ReviewPreviewCard";
import { WaitlistForm } from "@/components/WaitlistForm";
import { PRODUCT_LINKS } from "@/lib/product-links";
import shareImage from "@/assets/og.png.asset.json";
const TITLE = "NoSlop | Focus on sharing your story";
const DESCRIPTION =
  "An open-source marketing skill for any brand. Turn real everyday assets into thoughtful content with research, small experiments, and exact human approval.";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://noslop-marketing.lovable.app" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content: new URL(shareImage.url, "https://noslop-marketing.lovable.app").href,
      },
      {
        name: "twitter:image",
        content: new URL(shareImage.url, "https://noslop-marketing.lovable.app").href,
      },
    ],
    links: [{ rel: "canonical", href: "https://noslop-marketing.lovable.app" }],
  }),
  component: HomePage,
});
const WORKFLOW = [
  ["Research", "Find a useful question worth testing."],
  ["Capture", "Use real clips, photos, voice notes and everyday work."],
  ["Draft", "Find angles and draft platform variants in your voice."],
  ["Review", "You say Yes, Change, or No to the exact package."],
  ["Share", "Use a verified route, only after your approval."],
  ["Measure", "Learn from your results and review feedback."],
  ["Reuse", "Repeat the useful ideas with a fresh Yes."],
];
const RESEARCH = [
  {
    title: "A weekly hook & format radar",
    label: "Skill-guided research",
    body: "Gather current examples from your niche, note the source and date, and choose one audience question to test. Turn research into a small experiment, not another pile of tabs.",
  },
  {
    title: "Instagram Trial Reels",
    label: "Native account setup required",
    body: "Check account eligibility and Trial Reels availability in Instagram first. Run eligible tests natively and compare discovery results separately from ordinary Reels. The engine does not publish Trial Reels specifically.",
  },
  {
    title: "TikTok, on its own terms",
    label: "Native account setup required",
    body: "Adapt the opening, format, sound and search relevance to your audience. Check sound rights and account options. Review real results from the native account; no one-size-fits-all posting time.",
  },
  {
    title: "Instagram carousels that carry a story",
    label: "Skill-guided planning · native setup",
    body: "Use an ordered set of real photos or clear slides when an explanation, process or story needs more than one frame. Start with a useful cover, give each slide one job, and end with a relevant action. Review saves, shares and qualified responses at comparable post ages.",
  },
  {
    title: "TikTok photo carousels with native sound",
    label: "Native photo format · sound rights checked",
    body: "Keep the post as photos when a swipeable story fits. Plan the order, cover, caption and sound passage for TikTok. Check the native sound and account rights before sharing, then compare the available swipe and audience-action signals with other photo posts.",
  },
  {
    title: "Repeat. Revise. Retire.",
    label: "Your results, your taste",
    body: "Record what happened against your own baseline, then decide what earns another test. Reuse strong assets with fresh approval. Review notes help the skill learn your voice, not manufacture engagement.",
  },
];
const FAQ = [
  [
    "What is included now?",
    "The v0.4.0 marketing skill, Apache-2.0 source, setup documentation and optional local Python review dashboard. The skill guides research and experiments. The core engine takes finished media; it does not automatically connect accounts, render videos, pull analytics, schedule research jobs or publish Trial Reels specifically.",
  ],
  [
    "Can I use it for any brand?",
    "Yes. Artists, creators, local businesses, ecommerce, service businesses and nonprofits are examples, not limits. Your private profile describes your actual story, audience, assets and goal.",
  ],
  [
    "Is the skill the hosted service?",
    "No. Use the skill with your own file-reading agent, or run the local tool today without signing up. Hosted team workspaces are a separate optional waitlist, not a service available here today.",
  ],
  [
    "What about real accounts and privacy?",
    "This website never connects your accounts or asks for credentials. Brand setup stays in your browser and exports to files you control. Keep the richer profile private. Verify and configure any real connections locally before enabling an optional publishing adapter.",
  ],
  [
    "How do Trial Reels and TikTok work?",
    "Use the skill to plan a small test, then check eligibility, permissions and available features in the native account. Trial Reels discovery results stay separate. TikTok tests adapt opening, format, sound and search relevance; outcomes are not guaranteed.",
  ],
  [
    "What does it cost?",
    "The Apache-2.0 open-source license is free. Your agent, model provider or publishing tools may have their own costs. Hosted workspace availability and pricing are separate.",
  ],
];
function HomePage() {
  return (
    <div className="paper-grain min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 sm:py-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div>
            <p className="label-mono text-signal">
              A personal content agent that learns your brand's taste.
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">
              Focus on sharing your story.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              NoSlop helps turn what you already do into content worth sharing. Research, plan,
              review, and learn, while your voice stays yours.
            </p>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Bring your real material. The skill helps find useful angles and draft versions for
              your channels. You choose what earns a Yes.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href="https://grytrunclub.com"
                target="_blank"
                rel="noreferrer"
                aria-label="GRYT Run Club × Lovable Music Tech Hackathon Winner (opens grytrunclub.com)"
                className="inline-flex items-center gap-2 rounded border border-community-ink/20 bg-community px-3 py-2 text-xs font-medium text-community-ink transition-colors hover:border-community-ink/50"
              >
                <img src="/logos/gryt-bear.png" alt="" width={14} height={16} className="h-4 w-auto" />
                <span aria-hidden="true">×</span>
                <img src="/logos/lovable.svg" alt="" width={16} height={16} className="h-4 w-4" />
                <span>Music Tech Hackathon Winner</span>
              </a>
              <a
                href="https://grytphilly.com"
                target="_blank"
                rel="noreferrer"
                className="nav-link text-xs underline"
              >
                Born at Shake & Ship
              </a>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm font-medium">
              <Check className="h-4 w-4 text-signal" />
              Every post gets a human Yes.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button asChild variant="signal" size="xl">
                <Link to="/start">
                  Set up your brand <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="link" className="min-h-11 px-0">
                <a href="#review-demo">Try the review demo</a>
              </Button>
            </div>
            <p className="mt-3 font-mono text-xs text-muted-foreground">
              Open source. Use today. No signup needed.
            </p>
          </div>
          <div id="review-demo" className="scroll-mt-24">
            <ReviewPreviewCard />
          </div>
        </section>
        <section className="section-rule">
          <div className="section-inner">
            <p className="label-mono text-signal">01 / Your brand, not a template</p>
            <h2 className="section-title">Built around your story</h2>
            <div className="mt-6 grid gap-8 md:grid-cols-2">
              <p className="text-lg leading-relaxed text-muted-foreground">
                Spend more time living, making and serving people. Less time editing clips or
                administering content. NoSlop starts with what you actually do, not what an
                algorithm says you should pretend to be.
              </p>
              <div>
                <p className="text-base leading-relaxed">
                  One private profile per brand: your story, audience, voice, channels, actual
                  assets and goal.
                </p>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                  Artists. Creators. Local businesses. Ecommerce. Service businesses. Nonprofits. Or
                  something entirely your own.
                </p>
                <Button asChild variant="link" className="mt-3 min-h-11 px-0">
                  <Link to="/start">
                    Make your brand profile <ArrowRight />
                  </Link>
                </Button>
                <div>
                  <Button
                    asChild
                    variant="link"
                    className="min-h-12 whitespace-normal text-left px-0"
                  >
                    <Link to="/intake">
                      Have materials already? Build your audit brief <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="how-it-works" className="section-rule">
          <div className="section-inner">
            <p className="label-mono text-signal">02 / A human in the middle</p>
            <h2 className="section-title">How it works</h2>
            <p className="section-copy">
              Real material in. A thoughtful story out. Your approval is the hard stop.
            </p>
            <AgentBrain />
            <ol className="mt-8 grid grid-cols-1 gap-3 lg:grid-cols-7">
              {WORKFLOW.map(([name, line], i) => (
                <li
                  key={name}
                  className={`grid grid-cols-[2rem_1fr] gap-x-3 rounded-lg border p-3 lg:block lg:p-4 ${name === "Review" ? "border-signal-border bg-signal-soft" : "border-border bg-card"}`}
                >
                  <div className="row-span-2 flex flex-col items-start gap-2 lg:h-6 lg:flex-row lg:items-center lg:justify-between">
                    <span className="label-mono text-muted-foreground">0{i + 1}</span>
                    {name === "Review" && (
                      <span className="font-mono text-xs text-signal">You</span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold lg:mt-5">{name}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground lg:mt-2">
                    {line}
                  </p>
                </li>
              ))}
            </ol>
            <a
              href="#how-it-works"
              className="mt-5 flex min-h-12 items-center gap-3 border-b border-signal-border pb-3 font-mono text-xs text-signal"
            >
              <CornerUpLeft className="h-5 w-5" />
              Reuse → Draft / Research. Winners go around again.
            </a>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <p className="text-sm">
                <strong>Winners.</strong> Compare against your own baseline.
              </p>
              <p className="text-sm">
                <strong>Reuse.</strong> Bring useful parts back for fresh approval.
              </p>
              <p className="text-sm">
                <strong>Taste.</strong> Use review notes to draft closer to your voice.
              </p>
            </div>
            <div className="mt-8 grid gap-5 border-t border-border pt-6 md:grid-cols-2">
              <p className="flex items-start gap-3 text-sm leading-relaxed">
                <Lock className="mt-1 h-4 w-4 shrink-0 text-signal" />A Yes belongs to the exact
                media, caption, platforms and time. Change a word and it needs a new Yes.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                No comment bots, fake engagement or browser hacks. No posting without a person. Real
                clips, voice notes, photos and demonstrations keep editing to a minimum.
              </p>
            </div>
          </div>
        </section>
        <section id="research" className="section-rule">
          <div className="section-inner">
            <p className="label-mono text-signal">03 / Curiosity, not growth promises</p>
            <h2 className="section-title">Research & experiments</h2>
            <p className="section-copy">
              A current research routine that ends with a small test and a repeat, revise or retire
              decision.
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {RESEARCH.map((item) => (
                <article key={item.title} className="rounded-lg border border-border bg-card p-6">
                  <p className="label-mono text-signal">{item.label}</p>
                  <h3 className="mt-4 text-2xl font-bold">{item.title}</h3>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{item.body}</p>
                </article>
              ))}
            </div>
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              These are skill-guided workflows, not automatic account connections or scheduled
              research jobs. Bring native results back to your agent. No fake metrics, universal
              best time or guaranteed growth.
            </p>
          </div>
        </section>
        <section id="get-the-skill" className="section-rule">
          <div className="section-inner">
            <p className="label-mono text-signal">04 / Available now · v0.4.0</p>
            <h2 className="section-title">Use NoSlop today</h2>
            <p className="section-copy">
              Use the skill with a file-reading agent, or run the local review tool. Neither
              requires a hosted account.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="signal" size="xl">
                <a href={PRODUCT_LINKS.skill} target="_blank" rel="noopener noreferrer">
                  <Download />
                  Download skill
                </a>
              </Button>
              <Button asChild variant="outline" size="xl">
                <a href={PRODUCT_LINKS.source} target="_blank" rel="noopener noreferrer">
                  Full source <ArrowUpRight />
                </a>
              </Button>
              <Button asChild variant="outline" size="xl">
                <a href={PRODUCT_LINKS.guide} target="_blank" rel="noopener noreferrer">
                  Setup guide <ArrowUpRight />
                </a>
              </Button>
            </div>
            <div className="mt-10 grid gap-8 lg:grid-cols-2">
              <div>
                <h3 className="text-2xl font-bold">Install the marketing skill</h3>
                <p className="mt-3 leading-relaxed text-muted-foreground">
                  Download and unzip noslop-marketing.zip. Put its noslop-marketing folder in your
                  agent’s skills directory.
                </p>
                <CopyBlock
                  label="Codex"
                  text={
                    "unzip noslop-marketing.zip\nmkdir -p ~/.codex/skills/\ncp -R noslop-marketing ~/.codex/skills/"
                  }
                />
                <CopyBlock
                  label="Claude Code"
                  text={
                    "unzip noslop-marketing.zip\nmkdir -p ~/.claude/skills/\ncp -R noslop-marketing ~/.claude/skills/"
                  }
                />
                <p className="mt-4 text-sm text-muted-foreground">
                  Run with an agent that can read files, then ask:
                </p>
                <CopyBlock
                  label="Starter request"
                  text="Use noslop-marketing to onboard my brand and prepare my first content batch."
                />
                <a
                  href={PRODUCT_LINKS.skillSource}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nav-link underline"
                >
                  Read the skill source <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
              <div>
                <h3 className="text-2xl font-bold">Optional local dashboard</h3>
                <p className="mt-3 leading-relaxed text-muted-foreground">
                  Python 3.10 or newer. This starts a local review dashboard for finished media, not
                  a video editor.
                </p>
                <CopyBlock
                  label="macOS / Linux"
                  text={
                    'git clone https://github.com/MTADTA/media-engine.git\ncd media-engine\npython3 -m venv .venv\nsource .venv/bin/activate\npip install -e .\nnoslop init --brand my-brand --name "My Brand" --timezone UTC\nnoslop review --brand my-brand --port 8765'
                  }
                />
                <p className="text-sm leading-relaxed text-muted-foreground">
                  On Windows, activate with .venv\\Scripts\\activate. Open http://localhost:8765
                  after starting review.
                </p>
                <p className="mt-5 leading-relaxed text-muted-foreground">
                  Finished media enters the engine. Start in dry run with caps at zero. A separately
                  configured publishing adapter is optional and still requires exact human approval.
                  Keep credentials off this website.
                </p>
                <Button asChild variant="link" className="mt-4 min-h-11 px-0">
                  <Link to="/start">
                    Prepare your local brand files <ArrowRight />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
        <section className="section-rule">
          <div className="section-inner">
            <h2 className="section-title">A few straight answers</h2>
            <div className="mt-7 divide-y divide-border border-y border-border">
              {FAQ.map(([q, a]) => (
                <details key={q} className="py-2">
                  <summary className="min-h-11 cursor-pointer py-3 text-lg font-semibold">
                    {q}
                  </summary>
                  <p className="max-w-3xl pb-5 leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section id="community" className="section-rule bg-community/40">
          <div className="section-inner">
            <p className="label-mono text-community-ink">Born at Shake & Ship</p>
            <h2 className="section-title">Keep making. Meet your people.</h2>
            <p className="section-copy">
              NoSlop won the{" "}
              <a href="https://grytphilly.com" target="_blank" rel="noreferrer" className="underline">
                GRYT × Lovable hackathon
              </a>
              . Follow the organizers for what comes next:
              Lovable’s worldwide builder calendar and GRYT’s runs and community events are separate
              calendars.
            </p>
            <Button asChild variant="link" className="mt-4 min-h-12 px-0">
              <Link to="/events">
                Official calendars & a weekly reminder <ArrowRight />
              </Link>
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Dates and registration live with the organizers. No invented upcoming events or email
              signup.
            </p>
          </div>
        </section>
        <section id="waitlist" className="section-rule bg-surface-subtle/60">
          <div className="section-inner grid gap-8 lg:grid-cols-2">
            <div>
              <p className="label-mono text-signal">Optional / Hosted teams</p>
              <h2 className="section-title">Want a hosted team workspace?</h2>
              <p className="section-copy">
                Leave your email for future hosted access. The skill and local tool are ready to use
                without joining this list.
              </p>
              <p className="mt-5 text-sm text-muted-foreground">
                Your brand setup answers never go into the waitlist.
              </p>
            </div>
            <WaitlistForm />
          </div>
        </section>
      </main>
      <footer className="section-rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
          <p className="text-sm font-medium">NoSlop. Every post gets a human Yes.</p>
          <Link to="/events" className="nav-link">
            Community & reminders
          </Link>
          <a
            href={PRODUCT_LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            className="nav-link text-sm"
          >
            Apache-2.0 · GitHub <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      </footer>
    </div>
  );
}
