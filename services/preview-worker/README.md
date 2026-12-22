# WaveLibrary FFmpeg MP3 Preview Worker

Lightweight container service that converts private `track-downloads` audio (MP3/WAV) into crisp, faded **128 kbps MP3 previews** in `track-previews`.

## Environment Variables
- `SUPABASE_URL`: Your Supabase project URL (`https://<ref>.supabase.co`).
- `SUPABASE_SERVICE_ROLE_KEY`: Secret service role key (server-side ONLY — never commit).
- `WORKER_SHARED_SECRET`: Strong random secret matching `PREVIEW_WORKER_SECRET` in your Supabase Edge Function secrets.
- `PORT`: Optional (defaults to `8080`).

## Deploy Options
- **Fly.io:** `fly launch` → `fly secrets set SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... WORKER_SHARED_SECRET=...` → `fly deploy`
- **Cloud Run:** `gcloud run deploy wavelibrary-preview-worker --source . --set-env-vars ...`
- **Railway / Render:** Point to `services/preview-worker/Dockerfile` and set the 3 env vars above.

## Wire to Supabase Edge Function
```bash
supabase secrets set PREVIEW_WORKER_URL="https://<your-worker-url>" PREVIEW_WORKER_SECRET="<same-secret>"
supabase functions deploy trigger-preview-generation
```
