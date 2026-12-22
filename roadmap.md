# Roadmap
- [x] Assign the confirmed owner account its administrator role.
- [x] Add secure administrator sign-in, recovery, and protected dashboard. *(Code complete; live E2E verification pending)*
- [x] Add real statistics, searchable music management, single & bulk upload/edit, optional preview MP3 reuse, and confirmed deletion. *(Code complete; live E2E verification pending)*
- [x] Add administrator profile (display name and avatar) in Settings. *(Code complete; live E2E verification pending)*
- [ ] Verify security, dashboard flows, and public pages. *(Run `npm test`, `tsc --noEmit`, `npm run build`, and live E2E checks against Supabase)*

## Additional Features Implemented
- [x] Flowing animated SVG hero soundwave background (GPU-only, zero WebGL lag, reduced-motion safe).
- [x] 3-mode global music player (Bottom Bar, Upper Header Pill, Draggable Floating Card with queue & speed).
- [x] In-browser Offline Music library (IndexedDB), local audio import, Google Drive stream/cache, and YouTube online-only embed.
- [x] User Favorites & Playlists (localStorage for guests + Supabase cross-device sync when signed in).
- [x] Artist Profile drawer view (live published tracklist, stats, plus public `artist_profiles` bio/avatar/verified/socials).
- [x] Advanced music recommendations engine (`recommendForTrack` & `recommendForUser`).
- [x] Real per-artist analytics table in Admin Analytics (no payment/revenue-sharing system).
- [x] Client-side Web Audio API preview clip generator in Admin Track Editor.

## Post-Launch Stack (Code & Migrations Ready)
- [x] SQL migration written: `supabase/migrations/20261222140000_musician_accounts_submissions_library.sql` (tightens public `tracks` RLS to `rights_confirmed = true`, adds `musician` role, `submitted`/`rejected` statuses, `artist_profiles`, `user_favorites`, `user_playlists`, `user_playlist_tracks`, and Storage RLS).
- [x] Musician Studio drawer (`MusicianStudioDrawer.tsx`): account signup/signin, public Artist Profile editor, track submission for admin review, submission status & review notes.
- [x] Admin Submission Review & Approval queue (Pending Review / Rejected filters + Approve & Publish / Reject with notes dialogs in `/admin/tracks`).
- [x] Server-side FFmpeg MP3 preview worker (`services/preview-worker/`) + admin-only Edge Function (`supabase/functions/trigger-preview-generation/`).
- [x] Community Hub (`CommunityHub.tsx` + `supabase/migrations/20261222150000_community_hub.sql`, `20261222153000_community_reactions_media.sql`, `20261222154500_fix_reply_and_single_reaction.sql`): discussions (`Showcase`, `Track Requests`, `Tips & Tools`, `General`), optional titles & unlimited post/comment text, photo uploads, attached playable tracks, threaded replies, 1-reaction-per-user emoji reactions, Creators directory with follows, auto-clearing unread badges, and admin-only moderation/reports queue.
- [ ] Apply remaining migrations, re-run `supabase gen types typescript`, deploy Edge Functions, and deploy `services/preview-worker` to your container host.
- [ ] Revenue sharing / payout ledger *(deferred per README guidance against unnecessary payment systems)*.
