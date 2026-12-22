## Project rules
- Shared layout (Header, Footer, MusicPlayer) is mounted once in src/routes/__root.tsx; pages never render their own. Why: one consistent shell and a player that survives navigation.
- Audio playback goes through PlayerProvider/usePlayer in src/components/music/player-context.tsx. Why: only one track plays at a time across the site.
- Public pages get tracks from loadCatalogue (src/lib/catalogue.ts) in their route loader; database rows are mapped to Track in src/lib/track-mapping.ts, and src/lib/sample-data.ts is only the fallback while nothing is published. Why: one place decides what the library contains.
- Audio and cover files are private; public links come only from src/lib/tracks.server.ts after a visitor-level published-track read. Admin helpers may sign covers or avatars only after is_admin() with the caller's RLS client. Why: drafts and originals must not leak to visitors.
- Admin status comes only from the database is_admin() function (roles in public.user_roles, no client write policies). Why: nobody can promote themselves.
- The site is dark-only (`dark` class on <html>, tokens in :root). Why: brand direction is a dark media library.
- Search, filter and sort rules live in src/lib/filter-tracks.ts (pure, tested in src/test/filter-tracks.test.ts); the explore page keeps all of them in the URL. Why: one tested place for discovery logic.
- Track.audioUrl is optional; play controls are disabled without it and the player queue holds only tracks that have it. Why: never pretend audio exists before the backend supplies it.

- Administrator routes live under the client-only _authenticated gate; every admin server function also checks is_admin() using the caller's RLS client. Why: a UI redirect alone never protects data.
