# media-engine: a multi-brand media engine

`media-engine` takes short-form media from an inbox to scheduled posts and back again, for any
number of **artists and brands** side by side:

**ingest → caption → plan → review → publish → measure → recycle**

It is built around two promises:

1. **Nothing posts by accident.** A new brand defaults to its posting hold ON, every daily cap at 0
   and every route a dry run. A live send needs the hold cleared *and* an explicit `--live`. The two
   demo brands set small caps so the planner has something to schedule, and still cannot post.
2. **A Yes means exactly what you saw.** Approval is bound to a hash of the exact package
   (media bytes, caption words, platforms, time). Change one word and the Yes no longer counts.

The core is Python ≥ 3.10, standard library only. The Claude adapter is an optional extra. The
command is `media-engine`; the import package is `engine`.

**How it was made.** I design, direct, test and decide what ships; AI coding agents write most of
the code. This repository is a small public extraction of a private system I run for the
channels I manage. It was ported in one sitting, which is why the history is short. The private system,
its data and its accounts are not here.

**What you need to supply.** Nothing for the demo: two fictional brands ship with it and every
route is a dry run. To post for real you need your own Zernio account and API key; for Claude-written
captions, your own Anthropic API key. No keys, account IDs or real media are included.

This project is independent. It is not affiliated with or endorsed by Zernio, Anthropic, Instagram,
TikTok, YouTube or any other company whose service it mentions.

## Architecture

```mermaid
flowchart LR
  subgraph brand["brands/&lt;slug&gt;/ (one per artist or brand)"]
    cfg[brand.json<br/>handles · timezone · caps · voice · routes]
    inbox[inbox/<br/>media + JSON sidecars]
    data[(data/<br/>items · reviews · ops ledger · metrics)]
  end

  inbox --> ingest[ingest<br/>items.py]
  ingest --> caption[caption + judge<br/>models/]
  caption --> plan[plan<br/>timing.py]
  plan --> review[review server<br/>Yes · Change · No]
  review -->|hash of exact package| approval[approval.py]
  approval --> publish[publish.py]
  publish --> dry[DryRunPublisher<br/>default]
  publish --> zernio[ZernioPublisher<br/>--live + hold cleared]
  zernio --> ledger[(ledger.py<br/>hold · breakers · attempts)]
  zernio -.->|official API| net((Zernio))
  metricsin[metrics add] --> metrics[(metrics.py<br/>append-only)]
  metrics --> winners[winners.py]
  winners --> recycle[recycle.py]
  recycle --> caption
  winners --> taste[taste.py]
  review --> taste
  cfg -.-> caption & plan & publish
```

| Module | What it does |
|---|---|
| `brand.py` | Loads `brands/<slug>/brand.json`; safe defaults (cap 0, dry run, fake model). |
| `items.py` | Indexes the inbox; item identity includes the media hash. Drafts caption briefs. |
| `approval.py` | Yes/Change/No, append-only; a Yes binds the package digest; publish re-checks media on disk. |
| `timing.py` | Deterministic send-time suggestions in the brand's timezone: windows, quiet hours, gap, caps, DST-safe. |
| `ledger.py` | Jobs → attempt → receipt/unknown → reconcile. Posting hold (ON by default) and named breakers. |
| `publishers/` | `Publisher` protocol (`prepare` / `submit` / `status`), `DryRunPublisher`, `ZernioPublisher`. |
| `models/` | `CaptionModel` / `Judge` protocols, deterministic fakes, Claude adapter (lazy import). |
| `metrics.py` | Append-only snapshots; null ≠ 0; window values nearest-or-interpolated, never extrapolated. |
| `winners.py` | Small-sample labels (candidate / watch / underperformer …) against the brand's own baseline. |
| `recycle.py` | Proposes reposts of proven posts only, with spacing and weekly caps; proposals need a fresh review. |
| `taste.py` | Rebuilds a taste guide from review notes, with handles, links and contact details stripped. |
| `review/` | Loopback-only HTTP server; plain template + small JS module in `review/ui/` for a later design pass. |

## Quickstart (demo brands)

Two fictional brands ship in `brands/`: **demo-artist** (a musician, Chicago time) and
**demo-brand** (a made-up amp maker, London time).

```sh
python3 -m venv .venv && . .venv/bin/activate
pip install -e .                    # stdlib only; add '.[anthropic]' for Claude
python3 scripts/make_demo_media.py  # optional: 3 s 9:16 test clips (needs ffmpeg)

media-engine brands
media-engine ingest  --brand demo-artist          # index inbox + draft captions (fake model)
media-engine plan    --brand demo-artist          # suggest times in the brand's timezone
media-engine review  --brand demo-artist          # open the printed 127.0.0.1 URL; Yes / Change / No
media-engine publish --brand demo-artist          # dry run: writes data/dry-run/*.json, sends nothing
media-engine hold    --brand demo-artist          # posting_held: true (the default)
media-engine metrics --brand demo-artist add --platform instagram --item <id> \
                     --published 2026-11-20T01:30:00Z --read-at 2026-11-23T01:30:00Z --views 1200 --shares 14
media-engine metrics --brand demo-artist report   # winner labels
media-engine taste   --brand demo-artist          # data/taste-guide.md
media-engine recycle --brand demo-artist --item <id>
```

Without `pip install`, run any command as `PYTHONPATH=src python3 -m engine ...`.
Set `MEDIA_ENGINE_HOME` (or `--home`) to keep brands somewhere else.

### Going live (deliberately awkward)

1. Set `caps` above 0 for the platform in `brand.json`.
2. Route the platform to Zernio and add the account ID:
   `"publisher": {"routes": {"instagram": "zernio"}, "zernio": {"accounts": {"instagram": "<id>"}}}`.
3. Provide the key as `ZERNIO_API_KEY`, or in the macOS Keychain item `media-engine-zernio`.
   Keys are never written to files.
4. `media-engine hold --brand <slug> clear --reason "<who said go, and why>"`.
5. `media-engine publish --brand <slug> --live`.

Before any request, `ZernioPublisher.submit` checks `live=True`, the hold, breakers, the daily
cap, and the approval (re-hashing the media). Then it reserves a ledger attempt. A timeout is
recorded as `unknown` and blocks retries until it is reconciled.

### Using Claude for captions

Set `"model": {"provider": "anthropic", "id": "claude-sonnet-5-5"}` in `brand.json`, install
`.[anthropic]`, and provide `ANTHROPIC_API_KEY` (or Keychain item `media-engine-anthropic`).
Requests opt into server-side refusal fallbacks. The adapter has only been run against scripted
fakes, never the real service, and the minimum SDK version in `pyproject.toml` is an untested guess.

## Tests

```sh
python3 -m unittest discover -s tests -t .
python3 scripts/check_clean.py     # fails on private identifiers, local paths, key-like strings
```

The suite is 120 unit tests (standard-library `unittest`). I have run it on macOS with Python 3.11
and 3.15. A GitHub Actions workflow is set up to run both commands on Linux with Python 3.10 to
3.13; it had not run yet when this was written. Both commands also work in a downloaded ZIP with no
git: the checker then skips the virtualenv, caches, build output and per-brand data itself. The tests never touch the network: `urllib`, socket
connections and the Zernio transport are patched to fail. The review-server tests use an ephemeral
loopback port. The live Zernio and Anthropic paths are covered only against scripted fakes; the
suite does not exercise the real services.

## What's not included, and why

| Left out | Why |
|---|---|
| Browser automation (studio uploaders, web UI posting, comment bots) | Fragile against UI changes, against most platforms' terms, and a ban risk for the account. Use official APIs. |
| Buffer and other publisher adapters | v0 ships one clean API route (Zernio) plus dry run. Adapters can be added behind the `Publisher` protocol. |
| Automated engagement (likes, comments, DMs) | Same ToS risk, and it is not something to automate on someone else's account. |
| Metrics pulled from platform APIs | v0 records reads you enter (or import) by hand. API ingestion is per-platform work for v1. |
| The private engine's Bayesian time-slot model and trial-reel policies | Tuned to one account's history. v0 keeps the hard rules (windows, caps, spacing, DST) and drops the single-account statistics. |
| Rendering, editing and on-screen text | Separate tools; the engine starts from finished media. |
| Multi-user auth | The review server is a single-user loopback tool. Hosting it for a team needs real auth first. |

## Renaming

Change `PRODUCT_NAME` / `PRODUCT_TITLE` in `src/engine/__init__.py`. Derived from it: the user agent,
page title, the `<NAME>_HOME` environment variable, the install hint, and the Keychain service names
(`<name>-zernio`, `<name>-anthropic`). Renaming therefore means re-adding existing Keychain keys under the
new service names. The command and distribution name are set in `pyproject.toml`.

## License

Apache-2.0 (see `LICENSE`). See `docs/ORIGIN.md` for where this came from.
