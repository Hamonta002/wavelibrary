import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CloudDownload, Heart, Menu, Mic2, Search, ShieldCheck, UserRound, WifiOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { mainNav } from "./nav";
import { useAuth } from "@/components/auth/auth-context";
import { useLibrary } from "@/components/music/library-context";
import { useOffline } from "@/components/music/offline-context";
import { TopHeaderPlayer } from "@/components/music/TopHeaderPlayer";
import { usePlayer } from "@/components/music/player-context";
import { pendingSubmissionsCountQuery } from "@/lib/admin-queries";
import { fetchCommunityUnreadCounts } from "@/lib/community-hub";

const linkCls =
  "whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

export function Header() {
  const [open, setOpen] = useState(false);
  const { signedIn, isAdmin, displayName, avatarUrl, email } = useAuth();
  const { mode } = usePlayer();
  const {
    isOnline,
    savedTracks,
    unseenOfflineCount,
    markOfflineSeen,
    setDrawerOpen,
  } = useOffline();
  const {
    favoriteList,
    unseenFavoriteCount,
    markFavoritesSeen,
    seenSubmissionsCount,
    markSubmissionsSeen,
    syncSubmissionsSeenFloor,
    setDrawerOpen: setLibraryOpen,
    setDrawerTab: setLibraryTab,
    studioOpen,
    setStudioOpen,
    openCommunity,
    communityOpen,
    setCommunityOpen,
    communityLastSeenAt,
  } = useLibrary();

  function closeOverlays() {
    if (communityOpen) setCommunityOpen(false);
    if (studioOpen) setStudioOpen(false);
  }

  const pendingQuery = useQuery({
    ...pendingSubmissionsCountQuery(),
    enabled: isAdmin,
    refetchInterval: 30_000,
  });
  const pendingSubmissions = isAdmin ? (pendingQuery.data?.pending ?? 0) : 0;

  useEffect(() => {
    if (isAdmin && pendingQuery.data) {
      syncSubmissionsSeenFloor(pendingQuery.data.pending);
    }
  }, [isAdmin, pendingQuery.data, syncSubmissionsSeenFloor]);

  const unseenSubmissions = isAdmin
    ? Math.max(0, pendingSubmissions - seenSubmissionsCount)
    : 0;

  const communityUnreadQuery = useQuery({
    queryKey: ["community", "unread", communityLastSeenAt, isAdmin],
    queryFn: () => fetchCommunityUnreadCounts(communityLastSeenAt, isAdmin),
    enabled: !communityOpen,
    refetchInterval: 45_000,
    staleTime: 20_000,
  });
  const communityUnread = communityOpen ? 0 : (communityUnreadQuery.data?.total ?? 0);

  const accountLabel = displayName || email?.split("@")[0] || "Account";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <div onClick={closeOverlays} className="shrink-0">
          <Logo />
        </div>
        <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
          {mainNav.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              onClick={closeOverlays}
              className={linkCls}
              activeProps={{ className: "bg-secondary text-foreground" }}
              activeOptions={{ exact: true }}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              if (studioOpen) setStudioOpen(false);
              openCommunity("all");
            }}
            aria-current={communityOpen ? "page" : undefined}
            aria-label={
              communityUnread > 0
                ? `Community (${communityUnread} new)`
                : "Community"
            }
            className={`${linkCls} relative inline-flex items-center gap-1.5 ${
              communityOpen ? "bg-secondary text-foreground" : ""
            }`}
          >
            <span>Community</span>
            {communityUnread > 0 && (
              <span
                className="grid min-w-4 place-items-center rounded-full bg-sky-500 px-1 text-[10px] font-semibold leading-4 tabular-nums text-white"
                aria-hidden="true"
              >
                {communityUnread > 99 ? "99+" : communityUnread}
              </span>
            )}
          </button>
        </nav>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {mode === "top" && <TopHeaderPlayer />}
          <button
            type="button"
            onClick={() => {
              markFavoritesSeen();
              setLibraryTab("favorites");
              setLibraryOpen(true);
            }}
            aria-label={
              unseenFavoriteCount > 0
                ? `Open favorites and playlists (${unseenFavoriteCount} new)`
                : `Open favorites and playlists (${favoriteList.length} favorites)`
            }
            title={`Favorites & playlists (${favoriteList.length})`}
            className="relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:size-10"
          >
            <Heart className="size-5" aria-hidden="true" />
            {unseenFavoriteCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold tabular-nums text-white">
                {unseenFavoriteCount > 99 ? "99+" : unseenFavoriteCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              markOfflineSeen();
              setDrawerOpen(true);
            }}
            aria-label={
              !isOnline
                ? "Open offline music library (you are offline)"
                : unseenOfflineCount > 0
                  ? `Open offline and external music library (${unseenOfflineCount} new)`
                  : `Open offline and external music library (${savedTracks.length} saved)`
            }
            title={
              !isOnline
                ? "Offline mode · Open saved music"
                : `Offline music, Drive & YouTube (${savedTracks.length} saved)`
            }
            className="relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:size-10"
          >
            {!isOnline ? (
              <WifiOff className="size-4 text-amber-300" aria-hidden="true" />
            ) : (
              <CloudDownload className="size-5" aria-hidden="true" />
            )}
            {unseenOfflineCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground">
                {unseenOfflineCount > 99 ? "99+" : unseenOfflineCount}
              </span>
            )}
          </button>
          <Link
            to="/music"
            onClick={closeOverlays}
            aria-label="Search music"
            className="hidden size-10 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:grid"
          >
            <Search className="size-5" />
          </Link>

          {/* Signed-in account pill (avatar + display name) OR Musician Studio sign-in button */}
          {signedIn ? (
            <button
              type="button"
              onClick={() => {
                if (communityOpen) setCommunityOpen(false);
                setStudioOpen(true);
              }}
              aria-pressed={studioOpen}
              aria-label={`Open account studio for ${accountLabel}`}
              title={email ?? accountLabel}
              className={`hidden h-10 max-w-[180px] items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-secondary md:inline-flex ${
                studioOpen ? "border-primary/60 bg-secondary" : "border-border bg-card/80"
              }`}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  width={28}
                  height={28}
                  className="size-7 shrink-0 rounded-full border border-border/60 object-cover"
                />
              ) : (
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                  <UserRound className="size-4" aria-hidden="true" />
                </span>
              )}
              <span className="truncate">{accountLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (communityOpen) setCommunityOpen(false);
                setStudioOpen(true);
              }}
              aria-pressed={studioOpen}
              aria-label="Open Musician Studio"
              title="Musician Studio (submit music & artist profile)"
              className={`hidden items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-secondary md:inline-flex ${
                studioOpen ? "border-primary/60 bg-secondary" : "border-border"
              }`}
            >
              <Mic2 className="size-4 text-primary" aria-hidden="true" />
              Studio
            </button>
          )}

          {/* Private Admin link: ONLY rendered for verified administrators */}
          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => {
                closeOverlays();
                markSubmissionsSeen(pendingSubmissions);
              }}
              aria-label={
                unseenSubmissions > 0
                  ? `Admin (${unseenSubmissions} new pending submissions)`
                  : "Admin"
              }
              className="relative hidden items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/20 sm:inline-flex"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              <span>Admin</span>
              {unseenSubmissions > 0 && (
                <span
                  className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-sky-500 px-1 text-[10px] font-semibold leading-5 tabular-nums text-white ring-2 ring-background"
                  aria-hidden="true"
                >
                  {unseenSubmissions > 99 ? "99+" : unseenSubmissions}
                </span>
              )}
            </Link>
          )}

          <button
            type="button"
            className="grid size-9 place-items-center rounded-full text-foreground hover:bg-secondary sm:size-10 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-t border-border bg-background px-4 py-3 lg:hidden"
        >
          <ul className="grid gap-1">
            <li className="sm:hidden">
              <Link
                to="/music"
                onClick={() => {
                  closeOverlays();
                  setOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-base font-medium text-foreground hover:bg-secondary"
              >
                <Search className="size-4 text-primary" aria-hidden="true" />
                Search music
              </Link>
            </li>
            {mainNav.map((item) => (
              <li key={item.label}>
                <Link
                  to={item.to}
                  onClick={() => {
                    closeOverlays();
                    setOpen(false);
                  }}
                  className="block rounded-xl px-3 py-2.5 text-base font-medium text-foreground hover:bg-secondary"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (studioOpen) setStudioOpen(false);
                  openCommunity("all");
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-base font-medium text-foreground hover:bg-secondary"
              >
                <span>Community</span>
                {communityUnread > 0 && (
                  <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                    {communityUnread > 99 ? "99+" : communityUnread} new
                  </span>
                )}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (communityOpen) setCommunityOpen(false);
                  setStudioOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-base font-medium text-foreground hover:bg-secondary"
              >
                {signedIn ? (
                  <>
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt=""
                        width={28}
                        height={28}
                        className="size-7 shrink-0 rounded-full border border-border/60 object-cover"
                      />
                    ) : (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                        <UserRound className="size-4" aria-hidden="true" />
                      </span>
                    )}
                    <span className="truncate">{accountLabel}</span>
                  </>
                ) : (
                  <>
                    <Mic2 className="size-4 text-primary" aria-hidden="true" />
                    Musician Studio
                  </>
                )}
              </button>
            </li>
            {isAdmin && (
              <li>
                <Link
                  to="/admin"
                  onClick={() => {
                    closeOverlays();
                    setOpen(false);
                    markSubmissionsSeen(pendingSubmissions);
                  }}
                  className="flex items-center justify-between rounded-xl px-3 py-2.5 text-base font-medium text-primary hover:bg-secondary"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    Admin Dashboard
                  </span>
                  {unseenSubmissions > 0 && (
                    <span className="rounded-full bg-sky-500 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                      {unseenSubmissions > 99 ? "99+" : unseenSubmissions} new
                    </span>
                  )}
                </Link>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
