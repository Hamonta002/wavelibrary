import {
  CloudDownload,
  ExternalLink,
  FolderPlus,
  HardDrive,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Trash2,
  WifiOff,
  X,
  Youtube,
} from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { formatFileSize } from "@/lib/admin-upload";
import { formatDuration } from "@/lib/format";
import { youtubeEmbedUrl } from "@/lib/offline-storage";
import { cn } from "@/lib/utils";
import { useOffline } from "./offline-context";
import { usePlayer } from "./player-context";

const inputCls =
  "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/40";

const tabBtn =
  "flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors";

export function OfflineLibraryDrawer() {
  const {
    isOnline,
    drawerOpen,
    setDrawerOpen,
    drawerTab,
    setDrawerTab,
    savedTracks,
    savedIds,
    externalItems,
    activeYouTube,
    setActiveYouTube,
    storageUsage,
    storageQuota,
    lastError,
    lastNotice,
    clearMessages,
    saveLocalFileOffline,
    removeOffline,
    clearAllOffline,
    addGoogleDriveLink,
    addYouTubeLink,
    removeExternal,
    playOffline,
    playAllOffline,
    playGoogleDrive,
    playYouTube,
  } = useOffline();
  const { current, isPlaying, loading, toggle } = usePlayer();

  const [driveUrl, setDriveUrl] = useState("");
  const [driveTitle, setDriveTitle] = useState("");
  const [driveArtist, setDriveArtist] = useState("");
  const [driveBusy, setDriveBusy] = useState(false);

  const [ytUrl, setYtUrl] = useState("");
  const [ytTitle, setYtTitle] = useState("");

  if (!drawerOpen) return null;

  const totalOfflineBytes = savedTracks.reduce((sum, item) => sum + item.sizeBytes, 0);
  const gdriveItems = externalItems.filter((item) => item.kind === "gdrive");
  const youtubeItems = externalItems.filter((item) => item.kind === "youtube");
  const youtubeSingleVideos = youtubeItems.filter((item) => !item.isPlaylist);

  async function onImportLocal(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.currentTarget.files ?? []);
    e.currentTarget.value = "";
    for (const file of files) {
      await saveLocalFileOffline(file);
    }
  }

  async function onAddDrive(e: FormEvent) {
    e.preventDefault();
    setDriveBusy(true);
    await addGoogleDriveLink(driveUrl, driveTitle, driveArtist);
    setDriveBusy(false);
    setDriveUrl("");
    setDriveTitle("");
    setDriveArtist("");
  }

  async function onAddYouTube(e: FormEvent) {
    e.preventDefault();
    await addYouTubeLink(ytUrl, ytTitle);
    setYtUrl("");
    setYtTitle("");
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-background/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Offline and external music library"
      onClick={(e) => {
        if (e.target === e.currentTarget) setDrawerOpen(false);
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-card">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Offline & External
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Listen without Wi-Fi, or play Google Drive & YouTube links.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close offline library"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Network status banner */}
        {!isOnline && (
          <div className="mx-5 mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <WifiOff className="size-4 shrink-0" aria-hidden="true" />
            <span>You're offline. Saved tracks below still play with zero Wi-Fi.</span>
          </div>
        )}

        {/* Tabs */}
        <div className="mx-5 mt-4 flex gap-1 rounded-full border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => {
              setDrawerTab("offline");
              clearMessages();
            }}
            className={cn(
              tabBtn,
              drawerTab === "offline"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Offline ({savedTracks.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerTab("gdrive");
              clearMessages();
            }}
            className={cn(
              tabBtn,
              drawerTab === "gdrive"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Drive ({gdriveItems.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerTab("youtube");
              clearMessages();
            }}
            className={cn(
              tabBtn,
              drawerTab === "youtube"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            YouTube ({youtubeItems.length})
          </button>
        </div>

        {/* Status messages */}
        <div className="px-5 pt-3">
          {lastError && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
            >
              {lastError}
            </p>
          )}
          {lastNotice && (
            <p
              role="status"
              className="rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs text-primary"
            >
              {lastNotice}
            </p>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {drawerTab === "offline" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <CloudDownload className="size-4 text-primary" aria-hidden="true" />
                    Browser offline cache
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatFileSize(totalOfflineBytes)} saved
                    {storageQuota && storageUsage !== null
                      ? ` · ${formatFileSize(storageUsage)} / ${formatFileSize(storageQuota)}`
                      : ""}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground hover:bg-secondary">
                    <FolderPlus className="size-3.5 text-primary" aria-hidden="true" />
                    Import audio file
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
                      multiple
                      onChange={(e) => void onImportLocal(e)}
                      className="sr-only"
                    />
                  </label>

                  {savedTracks.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={playAllOffline}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground"
                      >
                        <Play className="size-3.5" aria-hidden="true" />
                        Play all
                      </button>
                      <button
                        type="button"
                        onClick={() => void clearAllOffline()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-destructive/40 px-3.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                      >
                        Clear all
                      </button>
                    </>
                  )}
                </div>
              </div>

              {savedTracks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/40 px-5 py-10 text-center">
                  <CloudDownload
                    className="mx-auto size-7 text-primary"
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-sm font-semibold text-foreground">
                    No offline tracks saved yet
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Click the cloud icon on any WaveLibrary track—or import an audio file above—to
                    listen even when the Wi-Fi goes out.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {savedTracks.map((meta) => {
                    const isActive = current?.id === meta.id;
                    const isThisPlaying = isActive && isPlaying;
                    const isThisLoading = isActive && loading;
                    return (
                      <li
                        key={meta.id}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border bg-card p-2.5 transition-colors",
                          isActive ? "border-primary/40 bg-primary/5" : "border-border"
                        )}
                      >
                        <img
                          src={meta.track.coverUrl}
                          alt=""
                          width={44}
                          height={44}
                          className="size-11 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {meta.track.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            {meta.track.artist} · {formatFileSize(meta.sizeBytes)}
                            {meta.track.durationSec > 0
                              ? ` · ${formatDuration(meta.track.durationSec)}`
                              : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => (isActive ? toggle() : playOffline(meta))}
                          aria-pressed={isThisPlaying}
                          aria-label={
                            isThisPlaying
                              ? `Pause ${meta.track.title}`
                              : `Play ${meta.track.title} offline`
                          }
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground transition-transform hover:scale-105"
                        >
                          {isThisLoading ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : isThisPlaying ? (
                            <Pause className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeOffline(meta.id)}
                          aria-label={`Remove ${meta.track.title} from offline`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {drawerTab === "gdrive" && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void onAddDrive(e)}
                className="space-y-3 rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <HardDrive className="size-4 text-primary" aria-hidden="true" />
                  Add Google Drive audio link
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Share the file as “Anyone with the link”. We stream it in WaveLibrary and attempt
                  offline caching (Google Drive often blocks browser caching via CORS—import the
                  file in the Offline tab if needed).
                </p>
                <input
                  type="url"
                  required
                  value={driveUrl}
                  onChange={(e) => setDriveUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  aria-label="Google Drive share link"
                  className={inputCls}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={driveTitle}
                    onChange={(e) => setDriveTitle(e.target.value)}
                    placeholder="Track title"
                    aria-label="Track title"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={driveArtist}
                    onChange={(e) => setDriveArtist(e.target.value)}
                    placeholder="Artist (optional)"
                    aria-label="Artist"
                    className={inputCls}
                  />
                </div>
                <button
                  type="submit"
                  disabled={driveBusy}
                  className="inline-flex h-9 w-full items-center justify-center rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {driveBusy ? "Adding & trying offline cache…" : "Add Google Drive track"}
                </button>
              </form>

              {gdriveItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No Google Drive links saved yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {gdriveItems.map((item) => {
                    const cached = savedIds.has(item.id);
                    const isActive = current?.id === item.id;
                    const isThisPlaying = isActive && isPlaying;
                    const isThisLoading = isActive && loading;
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors",
                          isActive ? "border-primary/40 bg-primary/5" : "border-border"
                        )}
                      >
                        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
                          <HardDrive className="size-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.artist} · {cached ? "Cached offline" : "Online stream"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => (isActive ? toggle() : playGoogleDrive(item))}
                          aria-pressed={isThisPlaying}
                          aria-label={isThisPlaying ? `Pause ${item.title}` : `Play ${item.title}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground transition-transform hover:scale-105"
                        >
                          {isThisLoading ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : isThisPlaying ? (
                            <Pause className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                          )}
                        </button>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.title} in Google Drive`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void removeExternal(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {drawerTab === "youtube" && (
            <div className="space-y-4">
              {activeYouTube && (
                <div className="overflow-hidden rounded-2xl border border-border bg-card">
                  <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      {(activeYouTube.isPlaylist || activeYouTube.queueVideoIds) && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">
                          <ListMusic className="size-3" aria-hidden="true" />
                          Playlist
                        </span>
                      )}
                      <span className="truncate font-medium text-foreground">
                        {activeYouTube.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveYouTube(null)}
                      aria-label="Close YouTube player"
                      className="shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      title={activeYouTube.title}
                      src={youtubeEmbedUrl(activeYouTube)}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                      className="size-full border-0"
                    />
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => void onAddYouTube(e)}
                className="space-y-3 rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <ListMusic className="size-4 text-primary" aria-hidden="true" />
                  Link YouTube video or playlist (online only)
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Paste any YouTube or YouTube Music playlist link (<code className="font-mono">?list=...</code>)
                  or single video link. Playlists play through YouTube's official embedded player
                  with built-in next/previous controls. Per YouTube's Terms of Service, audio
                  cannot be extracted offline.
                </p>
                <input
                  type="text"
                  inputMode="url"
                  required
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=... or watch?v=..."
                  aria-label="YouTube video or playlist URL"
                  className={inputCls}
                />
                <input
                  type="text"
                  value={ytTitle}
                  onChange={(e) => setYtTitle(e.target.value)}
                  placeholder="Title or playlist name (optional)"
                  aria-label="YouTube track or playlist title"
                  className={inputCls}
                />
                <button
                  type="submit"
                  className="inline-flex h-9 w-full items-center justify-center rounded-full bg-brand px-4 text-xs font-semibold text-primary-foreground"
                >
                  Save YouTube link
                </button>
              </form>

              {youtubeSingleVideos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    playYouTube({
                      id: "yt-queue-all",
                      kind: "youtube",
                      title: `Saved YouTube queue (${youtubeSingleVideos.length} songs)`,
                      artist: "YouTube Queue (online only)",
                      sourceUrl: youtubeSingleVideos[0]!.sourceUrl,
                      externalId: youtubeSingleVideos[0]!.externalId,
                      queueVideoIds: youtubeSingleVideos.map((v) => v.externalId),
                      addedAt: new Date().toISOString(),
                    })
                  }
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  <ListMusic className="size-3.5" aria-hidden="true" />
                  Play all saved videos as playlist ({youtubeSingleVideos.length})
                </button>
              )}

              {youtubeItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No YouTube videos or playlists linked yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {youtubeItems.map((item) => {
                    const isActive = activeYouTube?.id === item.id;
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors",
                          isActive ? "border-primary/40 bg-primary/5" : "border-border"
                        )}
                      >
                        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
                          {item.isPlaylist ? (
                            <ListMusic className="size-4" aria-hidden="true" />
                          ) : (
                            <Youtube className="size-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {item.isPlaylist ? "Playlist · Online only" : "Video · Online only"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => playYouTube(item)}
                          aria-label={`Play ${item.title}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground transition-transform hover:scale-105"
                        >
                          <Play className="size-3.5 translate-x-px" aria-hidden="true" />
                        </button>
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${item.title} on YouTube`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void removeExternal(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
