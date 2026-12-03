# NoSlop web starter

A generic, editable landing page and onboarding workspace for any brand. No personal brand media, results, account credentials, preferences or training records are bundled. Sample content is explicitly fictional. The product-only share graphic contains no person or clip.

- `/`: story-led explanation, practice review, platform strategies and skill downloads.
- `/start`: browser-only brand profile and engine configuration exports.
- `/intake`: intentions, self-reported access map, local content/training uploads, source-attributed contemporary comparison, readiness audit and JSON/Markdown/materials ZIP exports.
- `/events`: official GRYT/Lovable calendar links and an importable weekly calendar reminder.

## Run and verify

Use Node 22.12 or newer with npm. From this folder:

```sh
npm ci
npm test
npm run build
```

For development, choose and check an unused local port, then `npm run dev -- --port <port>`. The app uses React, TanStack Start and the Lovable Vite integration. The exported source was verified with 55 unit tests and a production build. The intake and reminder features run in the browser; the optional waitlist needs a separately configured Supabase backend and migrations under `drizzle/`. `.env.example` lists empty configuration names; never commit real values. Replace the placeholder project ID for your own deployment.

## Evidence and privacy

A browser readiness audit uses only supplied evidence; it does not inspect the meaning of video/audio, research a contemporary URL or test an account connection. Export the packet to the `noslop-marketing` skill and your own equipped agent for that work. Unknowns remain unverified. Attachments use IndexedDB and can be cleared; users intentionally control their exports. Platform eligibility, post types, native music rights and actual publishing routes need current verification. No social account is connected by this app.

The weekly `.ics` is a calendar reminder to check the organizers, not a live event feed or email subscription. The Python media engine is in the parent repository.

This is the sanitized portable source. Lovable hosting and its optional GitHub sync are configured separately; this folder contains no hosting account credentials.
