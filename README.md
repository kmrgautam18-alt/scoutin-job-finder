# ScoutIN — India Tech Job Finder & Scraper

A full-stack job discovery, authentic ATS scraping, resume matching, and application tracking platform focused on **software & tech roles in India and global remote teams**.

**Live Dashboard (GitHub Pages):** https://kmrgautam18-alt.github.io/scoutin-job-finder/

---

## Features

- **100% Authentic Verified Live Jobs (`1,282` roles across `34` official sources)** — zero fake or seed listings; every job links directly to the employer's official ATS page or verified public feed.
- **Multi-Source Scraper Engine** ([`server/scrapers.js`](server/scrapers.js), [`server/atsDirectory.js`](server/atsDirectory.js)):
  - **Official ATS Connectors**: Greenhouse, Lever & Ashby JSON APIs (Paytm, Sarvam AI, InMobi, Razorpay, CRED, Groww, Atlan, Slice, Fi Money, Zscaler, Stripe, Databricks, Okta, MongoDB, Datadog, Rubrik, Coinbase, GitLab, Twilio, Grafana Labs, Reddit, Dropbox, Supabase, OpenAI, Anthropic, Elastic, Pinterest, PostHog, Airbnb)
  - **Public Job APIs & RSS**: Remotive, Jobicy, RemoteOK, Arbeitnow, We Work Remotely RSS
  - **Live URL Quick-Scrape & Preview**: Auto-detects ATS boards, RSS/Atom XML, JSON APIs, JSON-LD `JobPosting` schema, custom CSS selectors, and DOM job links (with SSRF protection & rate limiting)
  - **Polite LinkedIn Guest Parser**: Stops gracefully on `HTTP 429` rate limits without bypassing protections
  - **Link Freshness Checker**: `POST /api/jobs/check-link` verifies live vs. expired postings
- **Smart Enrichment & Deduplication** ([`server/enrichment.js`](server/enrichment.js)): Automatic Indian city extraction, work mode (`remote`/`hybrid`/`onsite`), role category, experience level, tech-stack skills, INR LPA / USD / EUR / stipend salary parsing, and SHA-256 deduplication.
- **Resume Match Studio**: Paste skills or upload `.txt`/`.md` resume to score every role (`0–99%`), sort by best fit, and inspect matched vs. missing keywords.
- **Outreach Drafter**: One-click LinkedIn referral DM and cold recruiter email drafts tailored to each role.
- **Application Tracker & Insights**: Board & Table views with statuses, priorities, follow-up dates, notes, company watchlist, saved searches, market analytics, and CSV export.

## Local Development (Full-Stack)

```bash
# Install dependencies (using bun or npm)
bun install

# Build the React/Vite frontend
bun run build

# Start Express API + static frontend server on http://localhost:8080
bun start
```

> **Note:** Full-stack user persistence uses Firebase Auth (Google Sign-In) and Firestore Enterprise (`scoutin-db`) configured via `firebase-applet-config.json` and [`firestore.rules`](firestore.rules). The static live dashboard in `docs/index.html` works standalone in any browser with zero backend required.

## External Portal Notice

Closed portals such as **LinkedIn** (`HTTP 429`), **Naukri**, **Indeed**, **Wellfound**, and **Glassdoor** restrict automated bulk scraping behind logins or rate limits. The **Portals** tab includes one-click filtered search launchers for those sites instead of bypassing their protections.
