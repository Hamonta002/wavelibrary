# WaveLibrary

**Live Site:** https://wavelibrary.hamontabiswas002.workers.dev/

A dark-mode music discovery, streaming, download, and creator community platform built with React, TypeScript, TanStack Start, Tailwind CSS, and Supabase.

WaveLibrary lets visitors browse, search, filter, preview, and download clearly licensed tracks (both human-composed and AI-labeled), while giving musicians a full submission studio and administrators a role-protected management and moderation dashboard.

---

## Features

### Public Music Library
- **Discovery & Search**: Search by title, artist, genre, mood, instruments, and tags with URL-synced filters (genre, mood, music source type, duration, sorting).
- **Per-Track Licensing & AI Transparency**: Every track displays its actual license terms, commercial-use and attribution permissions, and AI-generation disclosure (never assuming universal royalty-free status).
- **Recommendations Engine**: Personalized "Recommended for you" picks driven by favorites, playlists, and recent listening (`src/lib/recommendations.ts`).
- **Category & AI Music Pages**: Dedicated landing pages for genres/categories, AI-generated music, and individual track details with SEO metadata and structured data (`JSON-LD`, `robots.txt`, `sitemap.xml`).
- **Draft Legal Pages**: Terms of Service, Privacy Policy, Music License, Copyright & Takedown Policy, and Contact (marked as drafts pending legal review).

### Persistent 3-Mode Global Player
- **Bottom Bar**, **Upper Header Pill**, and **Draggable Floating Card** (compact & expanded views) with queue management, playback speed, seek, and volume controls (`src/components/music/player-context.tsx`).
- Survives navigation and remains available inside the Community Hub and Musician Studio.

### Offline & External Library
- Save published tracks and import local audio files directly into browser **IndexedDB** for offline playback (with Service Worker support in production).
- Add **Google Drive** links for streaming (best-effort offline caching subject to CORS) and **YouTube** links via official embed (online only).
- **Favorites & Playlists**: Stored in `localStorage` for guests and automatically synced across devices via Supabase when signed in.

### Creator Community Hub
- Accessible from the persistent top navigation bar across every page.
- **Discussions**: `Showcase`, `Track Requests`, `Tips & Tools`, and `General` categories with search, `Latest` / `Most liked` sorting, and `Open` / `Fulfilled` request tracking.
- **Flexible Posts & Media**: Optional titles, no fixed text-length caps, optional photo uploads (`community-media` bucket with full-size lightbox), and attached playable WaveLibrary tracks.
- **Threaded Replies & Reactions**: Live replies and emoji reactions (`👍`, `❤️`, `🔥`, `👏`, `😂`, `😮`) limited to **1 active reaction per user** per post/comment (clicking another emoji switches your reaction).
- **Creators Directory**: Public `artist_profiles` merged with live catalog stats, verified badges, safe social links, and privacy-preserving aggregate follower counts.
- **Auto-Clearing Unread Markers**: Badges on Community, Favorites, Offline, and Admin Submissions clear automatically when viewed/clicked and only reappear when new activity arrives.
- **Moderation Queue** *(Admin only)*: Review and resolve/dismiss reports, pin/unpin discussions, and remove rule-breaking content.

### Musician Studio
- Full-viewport workspace matching the Admin dashboard layout, positioned beneath the persistent Header.
- Account sign-in/sign-up (with email confirmation resend), live overview KPIs, searchable/filterable track management, **Single** & **Bulk** uploads (auto-slug, auto-duration, optional MP3 preview reuse, client-side Web Audio preview clip tool), admin review notes, Recharts analytics, public artist profile editor, and password change.
- Strict isolation: musicians can only create/edit/delete their own `draft`/`submitted`/`rejected` tracks inside `submissions/<userId>/<trackId>/`. Only administrators can publish publicly.

### Administrator Dashboard
- Protected by client-side `_authenticated` gate **and** server-side `is_admin()` checks under Supabase Row Level Security (`public.user_roles`, no public admin registration).
- **Overview & Analytics**: Real database totals, publishing progress, Recharts plays-vs-downloads charts, and per-artist analytics.
- **Music Management**: Search, filter, upload (single & bulk), edit, replace files, delete (with safe storage cleanup), and approve/reject musician submissions (individually or via **Approve All**).
- **Hidden Admin Entry**: The `Admin` link in the header is rendered strictly for verified administrators.

---

## Tech Stack

- **Frontend / SSR**: React 19, TypeScript (strict), TanStack Start, TanStack Router, TanStack Query
- **Styling & UI**: Tailwind CSS v4, Radix UI primitives, Lucide icons, Recharts
- **Backend & Storage**: Supabase (PostgreSQL, Auth, Row Level Security, private/public Storage buckets, Edge Functions)
- **Testing & Tooling**: Vitest, Testing Library, ESLint, Prettier, Vite 8
- **Optional Worker**: Node.js + FFmpeg container (`services/preview-worker/`) for automated server-side MP3 preview generation

---

## Project Structure

```text
├── public/                     # Static cover artwork, favicon, sw.js, robots.txt, sitemap.xml
├── services/preview-worker/    # Optional FFmpeg MP3 preview generation microservice
├── src/
│   ├── components/
│   │   ├── admin/              # AdminLayout, TrackTable, TrackEditor, BulkTrackUploader, PreviewClipTool
│   │   ├── auth/               # AuthProvider (role + profile display name/avatar)
│   │   ├── common/             # Shared UI (HeroWaveBackground, EmptyState, LibraryError, legal notice)
│   │   ├── community/          # CommunityHub workspace
│   │   ├── layout/             # Header, Footer, Logo, navigation config
│   │   ├── music/              # Player, cards, offline library, favorites/playlists, Musician Studio
│   │   └── ui/                 # Radix-based reusable UI primitives
│   ├── integrations/supabase/  # Browser client, server admin client, auth middleware, DB types
│   ├── lib/                    # Queries, server functions, validation, filtering, recommendations, SEO
│   ├── routes/                 # File-based TanStack Start routes (public + _authenticated admin)
│   └── test/                   # Unit tests (Vitest)
└── supabase/
    ├── functions/              # Edge Functions (get-track-preview-url, download-track, trigger-preview-generation)
    └── migrations/             # Ordered PostgreSQL schema, triggers, storage buckets, and RLS policies
```

---

## Local Development

### Prerequisites
- Node.js 20+ and npm (or Bun)
- A Supabase project

### Setup

```bash
git clone https://github.com/Hamonta002/wavelibrary.git
cd wavelibrary
npm install
npm run dev
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the repository |
| `npm test` | Run Vitest unit tests once |
| `npx tsc --noEmit` | Run strict TypeScript type checking |

---

## Environment Variables

Create a local `.env` file (gitignored — never commit secrets):

```env
# Public (safe for client bundle)
VITE_SUPABASE_URL="https://<your-project-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<your-publishable-or-anon-key>"
VITE_SUPABASE_PROJECT_ID="<your-project-ref>"

# Server-side runtime
SUPABASE_URL="https://<your-project-ref>.supabase.co"
SUPABASE_PUBLISHABLE_KEY="<your-publishable-or-anon-key>"
```

Set **`SUPABASE_SERVICE_ROLE_KEY`** only in your **hosting provider's server secrets** (never in client code or committed `.env` files).

---

## Supabase Setup

### 1. Apply Migrations
Apply the SQL files in `supabase/migrations/` in chronological order via `supabase db push` or **Supabase Dashboard → SQL Editor**:

1. Initial schema migrations (`20261217*` – `20261221*`)
2. `20261222140000_musician_accounts_submissions_library.sql` — musician role, submission workflow, `artist_profiles`, cross-device favorites/playlists, and Storage RLS
3. `20261222150000_community_hub.sql` — community posts, comments, likes, follows, reports, and safe lookup RPCs
4. `20261222153000_community_reactions_media.sql` — *(upgrade)* optional titles, unlimited post/comment text, `community-media` bucket, and emoji reactions
5. `20261222154500_fix_reply_and_single_reaction.sql` — *(upgrade)* fixes reply/like counter trigger on photo posts and enforces 1 active reaction per user

*(Optional)* Regenerate TypeScript database types after applying migrations:

```bash
supabase gen types typescript --project-id <your-project-ref> > src/integrations/supabase/types.ts
```

### 2. Deploy Edge Functions

```bash
supabase functions deploy get-track-preview-url
supabase functions deploy download-track
supabase functions deploy trigger-preview-generation
```

### 3. Optional: FFmpeg Preview Worker
Deploy `services/preview-worker/` to Fly.io, Cloud Run, Railway, or Render (see `services/preview-worker/README.md`), then configure secrets:

```bash
supabase secrets set PREVIEW_WORKER_URL="https://<your-worker-url>" PREVIEW_WORKER_SECRET="<shared-secret>"
```

---

## Security Architecture

- **Private Media**: Track covers (`track-covers`), streaming previews (`track-previews`), and original downloads (`track-downloads`) are private buckets served through short-lived signed URLs after verifying published and rights-confirmed status.
- **Role-Based Admin Access**: Admin privilege comes solely from `public.is_admin()` (`public.user_roles` with no client write policies). Every admin server function verifies the caller's JWT and calls `assertAdmin()` with their RLS client.
- **Submission Isolation**: Musicians can only upload, edit, and delete files under `submissions/<userId>/<trackId>/` and cannot set `published`, `archived`, `featured`, `play_count`, or `download_count`.
- **Community Privacy**: Author badges read only public `artist_profiles` columns via RPC (never exposing user emails). Likes, reactions, and follower lists keep individual memberships private while serving aggregate counts via `SECURITY DEFINER` RPCs.
- **No Unnecessary Payments**: No billing or payout ledger is active in this release.

---

## Licensing Notice

Individual tracks on WaveLibrary carry their own listed licensing terms (commercial use and attribution requirements vary per track). Always verify each track's license details before use. The included Terms, Privacy, License, and Copyright pages are draft templates requiring human/legal review before public launch.
