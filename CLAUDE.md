# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Personal website for Noah Landesberg at https://www.noahlandesberg.com. Static site built with Astro, Markdown content, deployed on Netlify. Previously a Hugo + R blogdown site (2017–2026); pre-rebuild state preserved at the `v1-hugo-final` git tag.

## Commands

```sh
npm install              # install deps
npm run dev              # http://localhost:4321
npm run build            # → dist/
npm run preview          # serve dist/ on localhost:4321 (post-build sanity check)
```

There is no test suite, no linter, and no formatter configured. Verify changes by running `npm run build` and clicking through the affected pages with `npm run preview`.

Astro requires Node ≥ 22.12 (per `engines` in `astro/package.json`). Netlify is pinned to Node 22 in `netlify.toml`. If you bump Astro and the Netlify build fails with an engines error, that's the variable to update.

## Deploy & rollback

- Pushes to `master` deploy to production via Netlify (~1 min). PRs get auto-built deploy previews — the URL appears as a check on the PR.
- To roll back: Netlify dashboard → Deploys → previous successful deploy → "Publish deploy". One click, no git involved.
- Build config lives in `netlify.toml` (publish dir `dist`, command `npm run build`, Node 22). Overrides any dashboard build settings.

## Repo architecture

```
src/
├── content/blog/          Markdown blog posts (4 currently)
├── content.config.ts      Content collection schema (Astro 6 loader API)
├── data/lately.yaml       Entries for the /lately/ running log (see "Adding a Lately entry")
├── layouts/               BaseLayout (shell), PostLayout (post chrome)
├── components/            TalkToMe.astro (voice agent), FrozenPost.astro (renders a legacy post), PostList.astro (shared post list)
├── legacy/                Frozen R/blogdown posts: posts.ts (registry + head-asset data) + 3 raw HTML fragments
├── assets/                Build-time-optimized images (e.g. avatar.jpg)
├── pages/
│   ├── index.astro
│   ├── projects.astro
│   ├── lately.astro               /lately/ — running log + "Older writing" list
│   ├── 404.astro
│   └── blog/
│       ├── index.astro            /blog/ — combined post listing
│       ├── [...path].astro        /blog/<permalink>/ — Markdown posts via collection
│       └── post/<slug>.astro      /blog/post/<slug>/ — frozen R-rendered HTML, one shim per post
└── styles/global.css      All site styles (no framework, no Tailwind)

public/
├── image/                 Static images referenced by posts (book covers, etc.)
├── image/lately/          Photos for /lately/ entries (plain JPGs)
└── rmarkdown-libs/        Required JS/CSS runtime for the frozen DiagrammeR post
```

### Adding a Markdown blog post

Drop a file in `src/content/blog/<slug>.md`:

```md
---
title: My new post
date: 2026-05-05
permalink: post/my-new-post
description: One-line summary used by the meta description and post-list display.
---

Body in Markdown.
```

The `permalink` field controls the URL relative to `/blog/`. Conventionally `post/<slug>`. For one-off posts that need a non-`/post/` URL (the 2021-in-review post is an example), set `permalink` to the desired path.

### Adding a Lately entry

`/lately/` is a running log driven by `src/data/lately.yaml`. Prepend a new entry (newest-first by convention; the page sorts by `date` regardless):

```yaml
- date: 2026-06-01
  text: Got certified in [Wilderness First Aid](https://example.com).
  photo: wilderness-first-aid.jpg   # optional; plain JPG in public/image/lately/
  caption: Via a 2-day course.      # REQUIRED if photo is set
```

- `text` supports inline Markdown — **links, `**bold**`, and *italics* only** (hand-rolled `renderInline` in `lately.astro`, not a full Markdown parser).
- `caption` renders as **plain text** — no Markdown, no links. Any link must go in `text`.
- The build **throws** if an entry is missing `date`/`text`, or has a `photo` without a `caption`.
- Photos are plain JPGs in `public/image/lately/` (not run through Astro's `<Image>`).

## Architectural quirks worth knowing

These are the parts that don't make sense from reading any one file alone.

### Two routing systems for blog posts

Markdown posts (4) live in the content collection and render through the dynamic route `src/pages/blog/[...path].astro`, which calls `getStaticPaths` based on each post's `permalink` frontmatter field.

The three R-rendered posts from the blogdown era — DiagrammeR, rhymer intro, Reply All scraping — are NOT in the content collection. Their raw HTML fragments live in `src/legacy/`, and `src/legacy/posts.ts` is the registry: it imports each body via `?raw` and exports a `frozenPosts` array (title, date, description, body, `headAssets`) plus a `frozenPostsBySlug` lookup. Each page at `src/pages/blog/post/<slug>.astro` is a one-line shim that passes `frozenPostsBySlug['<slug>']` to the shared `src/components/FrozenPost.astro`, which wraps it in `PostLayout` and renders the body with `<Fragment set:html={...} />`.

The blog listing (`src/pages/blog/index.astro`) and the `/lately/` "Older writing" list combine both sources by importing `frozenPosts` and merging it with `getCollection('blog')` results, sorted newest-first. (The home page no longer lists posts — it's bio + Talk-to-me only.)

**Why**: re-running the original R code at build time would require maintaining R + blogdown forever. The pre-rendered HTML is the canonical artifact for those posts; we serve it as-is.

### DiagrammeR widget script handling

The DiagrammeR post's HTML body contains `<script>` tags for `htmlwidgets.js`, `viz.js`, `grViz.js`, plus inline `<script type="application/json">` data blocks per widget. Browsers don't execute `<script>` tags inserted via `set:html`, so each frozen post declares its loader scripts and stylesheet as a `headAssets` array in `src/legacy/posts.ts`; `stripHeadAssets()` removes those tags from the body and `FrozenPost.astro` re-emits them via the `head` slot (→ `PostLayout` → `BaseLayout`). The inline JSON data blocks are non-executing, so they ride along in the body and the htmlwidgets framework finds them via DOM queries.

Same pattern for the Reply All post's `kePrint.js` (kable tables).

If you regenerate the legacy fragments or change scripts they reference, update that post's `headAssets` in `src/legacy/posts.ts` — not the per-slug page.

### URL parity with the legacy Hugo site

Every post URL the prior Hugo site exposed must continue to resolve. The existing slugs:

- `/blog/post/building-my-website-with-blogdown/`
- `/blog/post/8-analytics-books-i-read-in-2017/`
- `/blog/post/2020-12-20-2020-lists/`
- `/blog/post/thinking-in-systems-with-diagrammer/` (frozen)
- `/blog/post/introducing-rhymer/` (frozen)
- `/blog/post/web-scraping-reply-all-transcripts/` (frozen)
- `/blog/2022-02-20-2021-in-review/` (note: not under `/post/`)

If you migrate a post, set `permalink` so the resulting URL matches the legacy one. The `2022-02-20-2021-in-review` outlier exists because Hugo's section directory mapping differed for that post; the Astro setup handles it via the per-post `permalink` field.

### PostHog is cookieless

PostHog is initialized in `src/layouts/BaseLayout.astro` with `persistence: 'memory'` (no cookies, no localStorage). Each visit is treated as a new identity. This is deliberate so the site doesn't need a consent banner. If you change `persistence`, factor in cookie-consent obligations.

The PostHog project key is read from `import.meta.env.PUBLIC_POSTHOG_KEY` (set in Netlify env vars). The init is guarded by `if (key)` so local builds without the env var don't crash; PostHog is just inert.

### Images

The legacy book-cover JPEGs in `public/image/` are intentionally NOT run through Astro's `<Image>` component — they're already small and referenced by Markdown posts that we don't want to transform. New typography-first images can be optimized through `<Image>` from `src/assets/` if added later.

### Talk-to-me voice agent

The "Talk to me" button on the homepage opens a voice conversation with an AI version of Noah (cloned voice, Claude as LLM). It's a play-around feature, not production-grade. Lives in:

- `src/components/TalkToMe.astro` — button + state machine (uses `@elevenlabs/client` SDK, no floating widget chrome)
- `docs/agent/persona.md` — source of truth for the agent's first message + system prompt (kept in repo for review/version control; **must be re-pasted into the ElevenLabs dashboard** when changed — nothing auto-syncs)
- `docs/agent/setup.md` — checklist for re-configuring the ElevenLabs agent (KB files, limits, data-collection fields)

**Env vars** (set on Netlify, Production + Deploy Preview scopes):

- `PUBLIC_ELEVENLABS_AGENT_ID` — the agent's public ID, shipped in HTML

**Reviewing calls.** Conversation history and transcripts live in the ElevenLabs dashboard under the agent's Conversations tab. There is no in-site logs UI. An earlier `/talk-to-me-logs/` admin page backed by a polling Netlify Function existed and was removed on 2026-05-26 — the dashboard covers the need. If you want call summaries surfaced elsewhere (email, sheet, etc.), that would be a new integration; nothing currently writes call data into this repo's domain.

**No test suite.** Verification happens via deploy previews. The conversational flow is verified by actually talking to it.

### Aesthetic conventions

The design is intentionally early-internet-flavored and leans on browser defaults: system serif body, monospace metadata, white `#ffffff` background, black `#000000` text. There is no brand accent. The only hues are the browser's three default link colors (`--link-blue` `#0000ee`, `--link-visited` `#551a8b`, `--link-active` `#ee0000`), and they show up only on interaction or in the playful bits: link hover, the site title's hover cascade, the `* * *` divider's color cycle, the 404 gradient, and the Talk-to-me call-state dot. Don't add new colors; if something needs color, use one of those three. CSS variables live at the top of `src/styles/global.css`.

Links are ink-colored. Links in page content carry a permanent thin underline (bold is reserved for emphasis, so never use weight to mark a link); header nav links are plain. All links turn `--link-blue` on hover. `::selection` is left to the browser.

H2s are plain (no decorative bar); hierarchy comes from size, weight and spacing. `<hr>` is restyled as a centered `* * *` editorial divider via `::before` content.

Dates on posts use one format everywhere (`Feb 20, 2022`, from `src/lib/dates.ts`), and `/blog/` and the `/lately/` "Older writing" section share one list component (`src/components/PostList.astro`). Post pages link back to `/lately/#writing`.

The Talk-to-me button is the one solid (ink-filled) element. It shows a mic icon and no status dot while idle; the dot appears only during a call.
