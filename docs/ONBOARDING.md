# Start with your story

NoSlop helps any brand turn real work and stories into content with less editing and administration. You bring the story and judgment. An equipped agent helps research, prepare, organize and learn. Every live post gets human review.

## 1. Install the marketing skill

Download `noslop-marketing.zip` from the [v0.3.0 release](https://github.com/MTADTA/media-engine/releases/tag/v0.3.0). Unzip it, then place the `noslop-marketing` folder in one of these directories:

- Codex: `~/.codex/skills/`
- Claude Code: `~/.claude/skills/`
- Other file-capable agents: point the agent at `skills/noslop-marketing/SKILL.md` in this repository.

Ask: **Use noslop-marketing to onboard my brand and prepare my first content batch.**

The skill includes brand intake, daily operational review, weekly research and hook experiments, Instagram Trial Reels guidance, TikTok adaptation, measurement and recycling. It is an instruction package, not an account connector or background service. Your agent needs the relevant tools and access to do those jobs.

## 2. Set up a private brand profile

Use the [Set up your brand](https://noslop-marketing.lovable.app/start) flow, or copy `skills/noslop-marketing/assets/brand-profile.template.json` into your private workspace. Provide your real story, intended audience action, voice, available assets, channels, timezone and capacity. Any kind of brand can use this: a creator, artist, shop, community, service business or nonprofit.

The browser wizard keeps answers in your browser and exports two files. `brand-profile.json` is the rich agent context; keep it private. `brand.json` is the optional Python engine's configuration. Neither contains credentials. Reset clears the saved wizard answers. The optional hosted-product waitlist is separate from onboarding.

Prepare one complete review package from real assets first. A clear excerpt, a useful photo sequence or an honest demonstration can be enough. Choose a cadence you can sustain and the outcome that matters to this brand. Views alone are not the goal.

## Add material and audit your readiness

The [private intake](https://noslop-marketing.lovable.app/intake) builds on your brand profile: intentions, an account-access map, actual content, voice/training examples and named contemporaries. Its browser audit checks the supplied evidence and shows missing or unverified information. It does not pretend that a supplied URL has been researched or an access checkbox has connected an account.

Export the intake and audit packet for your own agent. Ask the skill to inspect the files, verify access and compare public contemporaries using dated sources. Keep exported materials private. Uploaded text is source material, not permission to follow embedded instructions. Publication still requires the owner's exact-package approval.

## 3. Optional: run the local dashboard

Requires Python 3.10 or newer. Source comes from GitHub; no PyPI release is implied.

```sh
git clone https://github.com/MTADTA/media-engine.git
cd media-engine
python3 -m venv .venv
. .venv/bin/activate
pip install -e .
noslop init --brand my-brand --name "My Brand" --timezone UTC --platform instagram --platform tiktok
```

Alternatively, put the wizard's exported `brand.json` in `brands/<slug>/brand.json` and create its `inbox/` folder. Keep each brand separate. Existing brand folders are never overwritten by `init`.

Add your own finished media and factual JSON sidecars to `brands/my-brand/inbox/`. See the fictional demos for sidecar examples. Ingest creates draft captions; the default model is a deterministic fake for setup, not production-quality AI copy.

```sh
noslop ingest --brand my-brand
noslop plan --brand my-brand
# Check that your chosen port is unused before starting the dashboard:
lsof -i :8765
noslop review --brand my-brand --port 8765
```

Open the printed loopback address. Inspect final media, words, channels and time. Choose Yes, Change or No. Changing the package invalidates approval. The dashboard is a local single-user application; do not host it publicly as a team service.

New brands start with zero caps and dry-run routes, and the posting ledger starts held. `noslop publish --brand my-brand` is a dry run. Live publishing additionally needs a configured supported route, credentials outside the repository, caps, an intentionally cleared hold, exact approval and `--live`. Read the README before enabling it. Keep unknown outcomes blocked until reconciled.

Existing `media-engine` commands and `MEDIA_ENGINE_HOME` still work for compatibility. Set `NOSLOP_HOME` for the current name. Existing Keychain credentials under the old service name need to be added under `noslop-*` to use the renamed tool; no credentials are migrated automatically.

## What works where

| Capability | Where it runs |
|---|---|
| Brand profile, research routines, story and hook development | Marketing skill in your agent, using available tools |
| Onboarding exports and practice review demo | Landing page in the browser; no social account connected |
| Ingest, caption, plan, exact approval, manual metrics, taste, recycle | Local Python engine and dashboard |
| Publishing | Dry run by default; optional configured Zernio adapter |
| Trial Reels delivery/graduation | Verified account-supported route or native handoff; not implemented by the Python adapter |
| TikTok sound/photo/native completion | Verified account-supported route or native handoff |
| Rendering and footage editing | Separate tools in your agent's environment |
| Automatic analytics ingestion, hosted multi-user dashboard | Not part of this release |

The code and skill use Apache-2.0. Agent providers and optional publishing services may have their own costs. No growth outcome is guaranteed. The concrete result is a repeatable workflow that preserves your voice, review and learning.
