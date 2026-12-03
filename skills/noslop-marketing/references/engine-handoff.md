# Optional local engine and dashboard

Source and installation: https://github.com/MTADTA/media-engine . The product and command are NoSlop (`noslop`); the repository retains its original URL.

The Python engine starts from finished media. It provides isolated brand folders, captions, timezone-aware planning, a loopback review dashboard, exact-package approval checks, dry-run publication, an optional Zernio adapter, manually entered metric snapshots, winner candidates, taste notes and recycle proposals.

It does not render clips, authorize accounts, fetch platform metrics automatically, run persistent research routines, publish Trial Reels specifically or provide a hosted multi-user dashboard. The marketing skill guides an equipped agent through those workflows and records native handoffs. Distinguish this release's capabilities from a customized private deployment.

Install the engine in a virtual environment. Create a brand with `noslop init --brand my-brand --name "My Brand" --timezone UTC --platform instagram --platform tiktok`. Or export engine-compatible `brand.json` from the onboarding site into `brands/my-brand/`. Keep the richer `brand-profile.json` beside it in the private workspace.

Put real media and factual JSON sidecars in the inbox. Run ingest, plan and review, using `noslop --help` for command details. Before starting a dashboard server, choose an unused local port. The review server is single-user and loopback-only; do not expose it publicly as a team service.

Review shows the exact media, caption, platforms and suggested time. Yes/Change/No is bound to a package digest. Any change needs a new Yes. Posting starts held; routes default to dry run. Live sends additionally require configured credentials, account routes, nonzero caps, an explicitly cleared hold and `--live`. Keep credentials outside profiles and version control. Reconcile unknown outcomes before retrying.

The website offers a practice dashboard only. Its Yes button never authorizes a live account. Exported onboarding has caps at zero and dry-run routes. A visitor can install the skill and local engine without joining the hosted-product waitlist.
