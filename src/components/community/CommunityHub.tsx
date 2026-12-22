import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Flag,
  Heart,
  HelpCircle,
  ImagePlus,
  Lightbulb,
  Loader2,
  Menu,
  MessageSquare,
  Mic2,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  SmilePlus,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertBanner,
  Cover,
  adminButton,
  adminCard,
  adminDanger,
  adminInput,
  adminOutline,
  errorText,
} from "@/components/admin/admin-ui";
import { useAuth } from "@/components/auth/auth-context";
import { EmptyState } from "@/components/common/EmptyState";
import { LogoMark } from "@/components/layout/Logo";
import { useLibrary, type CommunityTab } from "@/components/music/library-context";
import { usePlayer } from "@/components/music/player-context";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { catalogueQuery } from "@/lib/catalogue";
import { artistAvatarPublicUrl, type ArtistProfile } from "@/lib/community";
import {
  COMMUNITY_CATEGORY_LABELS,
  COMMUNITY_REACTIONS,
  COMMUNITY_REPORT_LABELS,
  addPostComment,
  communityImagePublicUrl,
  createCommunityPost,
  deleteCommunityPost,
  deletePostComment,
  fetchCommentReactions,
  fetchCommunityPosts,
  fetchCommunityReports,
  fetchPostComments,
  fetchPostReactions,
  fetchPublicArtistsDirectory,
  removeCommunityImage,
  resolveCommunityReport,
  submitCommunityReport,
  toggleArtistFollow,
  toggleCommentReaction,
  toggleCommunityPostLike,
  togglePostReaction,
  updateCommunityPost,
  uploadCommunityImage,
  validateCommunityImage,
  type CommunityAuthorBadge,
  type CommunityCategory,
  type CommunityCommentRow,
  type CommunityReaction,
  type CommunityReportReason,
  type CommunityReportRow,
  type CommunityReportStatus,
  type ReactionCountsMap,
  type UserReactionsMap,
} from "@/lib/community-hub";
import { resolveTracks } from "@/lib/track-mapping";
import type { Track } from "@/lib/types";

interface PostWithMeta {
  id: string;
  author_id: string;
  category: CommunityCategory;
  title: string;
  body: string;
  image_path?: string | null;
  track_id: string | null;
  request_status: "open" | "fulfilled" | null;
  pinned: boolean;
  likes_count: number;
  comments_count: number;
  created_at: string;
  updated_at: string;
}

function ReactionBar({
  counts,
  mine,
  onReact,
  pickerOpen,
  onTogglePicker,
  compact = false,
  showLikeButton = false,
}: {
  counts: Partial<Record<CommunityReaction, number>> | undefined;
  mine: Set<CommunityReaction> | undefined;
  onReact: (reaction: CommunityReaction) => void;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  compact?: boolean;
  showLikeButton?: boolean;
}) {
  const pillCls = compact ? "h-6 px-2 text-[11px]" : "h-8 px-2.5 text-xs";
  const activeReactions = COMMUNITY_REACTIONS.filter((r) => {
    const count = counts?.[r.key] ?? 0;
    const isMine = Boolean(mine?.has(r.key));
    if (showLikeButton && r.key === "like") return false;
    return count > 0 || isMine;
  });

  const likeCount = counts?.["like"] ?? 0;
  const liked = Boolean(mine?.has("like"));

  return (
    <div className="relative inline-flex flex-wrap items-center gap-1.5">
      {showLikeButton && (
        <button
          type="button"
          onClick={() => onReact("like")}
          aria-pressed={liked}
          aria-label={liked ? "Remove like" : "Like"}
          className={`inline-flex items-center gap-1 rounded-full border font-medium transition-colors ${pillCls} ${
            liked
              ? "border-primary/40 bg-primary/15 text-primary"
              : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
          }`}
        >
          <span aria-hidden="true">👍</span>
          <span>Like</span>
          {likeCount > 0 && <span className="tabular-nums">{likeCount}</span>}
        </button>
      )}

      {activeReactions.map((r) => {
        const count = counts?.[r.key] ?? 0;
        const isMine = Boolean(mine?.has(r.key));
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => onReact(r.key)}
            aria-pressed={isMine}
            aria-label={`${r.label} reaction (${count})`}
            title={r.label}
            className={`inline-flex items-center gap-1 rounded-full border font-medium transition-colors ${pillCls} ${
              isMine
                ? "border-primary/40 bg-primary/15 text-primary"
                : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
            }`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            {count > 0 && <span className="tabular-nums">{count}</span>}
          </button>
        );
      })}

      <button
        type="button"
        onClick={onTogglePicker}
        aria-expanded={pickerOpen}
        aria-label="Add reaction"
        title="Add reaction"
        className={`inline-flex items-center justify-center rounded-full border border-border bg-background/50 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground ${
          compact ? "h-6 w-7" : "h-8 w-8"
        }`}
      >
        <SmilePlus className={compact ? "size-3" : "size-3.5"} aria-hidden="true" />
      </button>

      {pickerOpen && (
        <div
          role="menu"
          aria-label="Choose a reaction"
          className="absolute bottom-full left-0 z-30 mb-1.5 flex items-center gap-0.5 rounded-full border border-border bg-surface/95 p-1 shadow-card backdrop-blur-xl"
        >
          {COMMUNITY_REACTIONS.map((r) => {
            const isMine = Boolean(mine?.has(r.key));
            return (
              <button
                key={r.key}
                type="button"
                role="menuitem"
                title={r.label}
                aria-label={r.label}
                onClick={() => {
                  onReact(r.key);
                  onTogglePicker();
                }}
                className={`grid size-8 place-items-center rounded-full text-base transition-transform hover:scale-110 hover:bg-secondary ${
                  isMine ? "bg-primary/20" : ""
                }`}
              >
                {r.emoji}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface DirectoryArtist {
  key: string;
  userId: string | null;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  verified: boolean;
  websiteUrl: string | null;
  youtubeUrl: string | null;
  spotifyUrl: string | null;
  trackCount: number;
  totalPlays: number;
  totalDownloads: number;
  followers: number;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function categoryBadgeClass(cat: CommunityCategory): string {
  if (cat === "showcase") return "border-primary/30 bg-primary/10 text-primary";
  if (cat === "request") return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  if (cat === "tips") return "border-sky-500/30 bg-sky-500/10 text-sky-300";
  return "border-border bg-secondary/70 text-muted-foreground";
}

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function CommunityHub() {
  const {
    communityOpen,
    setCommunityOpen,
    communityTab,
    setCommunityTab,
    setStudioOpen,
    openArtistProfile,
    communityLastSeenAt,
    markCommunitySeen,
  } = useLibrary();
  const { userId, signedIn, isAdmin, displayName, avatarUrl } = useAuth();
  const { current, isPlaying, toggle, mode } = usePlayer();
  const catalogue = useQuery({ ...catalogueQuery, enabled: communityOpen });
  const [seenSnapshot, setSeenSnapshot] = useState<string | null>(null);
  const [clearedTabs, setClearedTabs] = useState<Set<CommunityTab>>(() => new Set());
  const [seenReportsCount, setSeenReportsCount] = useState(0);

  const tracks = useMemo(() => resolveTracks(catalogue.data ?? []), [catalogue.data]);
  const tracksById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [posts, setPosts] = useState<PostWithMeta[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [authors, setAuthors] = useState<Map<string, CommunityAuthorBadge>>(new Map());

  const [artistProfiles, setArtistProfiles] = useState<ArtistProfile[]>([]);
  const [followerCounts, setFollowerCounts] = useState<Map<string, number>>(new Map());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followsAvailable, setFollowsAvailable] = useState(false);

  const [reports, setReports] = useState<CommunityReportRow[]>([]);
  const [reportFilter, setReportFilter] = useState<"all" | CommunityReportStatus>("open");

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"latest" | "popular">("latest");
  const [requestStatusFilter, setRequestStatusFilter] = useState<"all" | "open" | "fulfilled">("all");
  const [artistSearch, setArtistSearch] = useState("");

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Post composer / editor modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<PostWithMeta | null>(null);
  const [postCategory, setPostCategory] = useState<CommunityCategory>("showcase");
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postTrackId, setPostTrackId] = useState<string>("none");
  const [postImageFile, setPostImageFile] = useState<File | null>(null);
  const [postImagePreviewUrl, setPostImagePreviewUrl] = useState<string | null>(null);
  const [existingImagePath, setExistingImagePath] = useState<string | null>(null);
  const [postBusy, setPostBusy] = useState(false);
  const [postError, setPostError] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Emoji reactions state
  const [postReactionCounts, setPostReactionCounts] = useState<ReactionCountsMap>(new Map());
  const [postUserReactions, setPostUserReactions] = useState<UserReactionsMap>(new Map());
  const [commentReactionCounts, setCommentReactionCounts] = useState<ReactionCountsMap>(new Map());
  const [commentUserReactions, setCommentUserReactions] = useState<UserReactionsMap>(new Map());
  const [reactionsAvailable, setReactionsAvailable] = useState(true);
  const [openPickerKey, setOpenPickerKey] = useState<string | null>(null);

  // Expanded comments per post
  const [expandedPostIds, setExpandedPostIds] = useState<Set<string>>(new Set());
  const [commentsByPost, setCommentsByPost] = useState<Map<string, CommunityCommentRow[]>>(new Map());
  const [commentsLoading, setCommentsLoading] = useState<Set<string>>(new Set());
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "post"; item: PostWithMeta }
    | { kind: "comment"; postId: string; item: CommunityCommentRow }
    | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Report dialog
  const [reportTarget, setReportTarget] = useState<{
    postId: string | null;
    commentId: string | null;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<CommunityReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [reportBusy, setReportBusy] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [postsRes, dirRes, reportsRes] = await Promise.all([
          fetchCommunityPosts(userId),
          fetchPublicArtistsDirectory(userId),
          isAdmin ? fetchCommunityReports() : Promise.resolve({ reports: [], migrationMissing: false }),
        ]);
        setMigrationMissing(postsRes.migrationMissing);
        setPosts(postsRes.posts);
        setLikedIds(postsRes.likedIds);
        setAuthors((prev) => {
          const next = new Map(prev);
          for (const [k, v] of postsRes.authors) next.set(k, v);
          return next;
        });
        setArtistProfiles(dirRes.artists);
        setFollowerCounts(dirRes.followerCounts);
        setFollowingIds(dirRes.followingIds);
        setFollowsAvailable(dirRes.followsAvailable);
        setReports(reportsRes.reports);
        if (!postsRes.migrationMissing && postsRes.posts.length > 0) {
          const rx = await fetchPostReactions(
            postsRes.posts.map((p) => p.id),
            userId
          );
          setPostReactionCounts(rx.counts);
          setPostUserReactions(rx.mine);
          setReactionsAvailable(rx.available);
        }
      } catch (err) {
        setError(errorText(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [userId, isAdmin]
  );

  useEffect(() => {
    if (!communityOpen) return;
    setSeenSnapshot(communityLastSeenAt);
    setClearedTabs(new Set([communityTab]));
    try {
      const saved = Number(window.localStorage.getItem("wavelibrary-seen-reports-v1"));
      setSeenReportsCount(Number.isFinite(saved) && saved > 0 ? Math.trunc(saved) : 0);
    } catch {
      setSeenReportsCount(0);
    }
    markCommunitySeen();
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityOpen, loadData]);

  useEffect(() => {
    if (!communityOpen) return;
    setClearedTabs((prev) => {
      if (prev.has(communityTab)) return prev;
      const next = new Set(prev);
      next.add(communityTab);
      return next;
    });
  }, [communityOpen, communityTab]);

  useEffect(() => {
    return () => {
      if (postImagePreviewUrl) URL.revokeObjectURL(postImagePreviewUrl);
    };
  }, [postImagePreviewUrl]);

  useEffect(() => {
    if (!communityOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (lightboxUrl) {
        setLightboxUrl(null);
        return;
      }
      if (openPickerKey) {
        setOpenPickerKey(null);
        return;
      }
      if (document.querySelector('[role="alertdialog"], [role="listbox"]')) return;
      setCommunityOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [communityOpen, setCommunityOpen, lightboxUrl, openPickerKey]);

  const directoryArtists = useMemo<DirectoryArtist[]>(() => {
    const byKey = new Map<string, DirectoryArtist>();

    for (const ap of artistProfiles) {
      const key = ap.display_name.trim().toLowerCase();
      byKey.set(key, {
        key,
        userId: ap.id,
        displayName: ap.display_name,
        bio: ap.bio,
        avatarUrl: artistAvatarPublicUrl(ap.avatar_path),
        verified: ap.verified,
        websiteUrl: safeExternalUrl(ap.website_url),
        youtubeUrl: safeExternalUrl(ap.social_links?.["youtube"]),
        spotifyUrl: safeExternalUrl(ap.social_links?.["spotify"]),
        trackCount: 0,
        totalPlays: 0,
        totalDownloads: 0,
        followers: followerCounts.get(ap.id) ?? 0,
      });
    }

    for (const t of tracks) {
      const name = t.artist.trim() || "WaveLibrary Artist";
      const key = name.toLowerCase();
      const existing = byKey.get(key);
      if (existing) {
        existing.trackCount += 1;
        existing.totalPlays += t.plays;
        existing.totalDownloads += t.downloads;
      } else {
        byKey.set(key, {
          key,
          userId: null,
          displayName: name,
          bio: "",
          avatarUrl: null,
          verified: false,
          websiteUrl: null,
          youtubeUrl: null,
          spotifyUrl: null,
          trackCount: 1,
          totalPlays: t.plays,
          totalDownloads: t.downloads,
          followers: 0,
        });
      }
    }

    return Array.from(byKey.values()).sort(
      (a, b) =>
        Number(b.verified) - Number(a.verified) ||
        b.totalDownloads - a.totalDownloads ||
        b.trackCount - a.trackCount ||
        a.displayName.localeCompare(b.displayName)
    );
  }, [artistProfiles, tracks, followerCounts]);

  const filteredArtists = useMemo(() => {
    const q = artistSearch.trim().toLowerCase();
    if (!q) return directoryArtists;
    return directoryArtists.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) || a.bio.toLowerCase().includes(q)
    );
  }, [directoryArtists, artistSearch]);

  const categoryCounts = useMemo(() => {
    const out = { all: posts.length, showcase: 0, request: 0, tips: 0, general: 0 };
    for (const p of posts) out[p.category] += 1;
    return out;
  }, [posts]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === "open").length,
    [reports]
  );

  useEffect(() => {
    if (!communityOpen || !isAdmin) return;
    if (communityTab === "moderation") {
      setSeenReportsCount(openReportsCount);
      try {
        window.localStorage.setItem("wavelibrary-seen-reports-v1", String(openReportsCount));
      } catch {
        // Ignore storage errors.
      }
    } else if (openReportsCount < seenReportsCount) {
      setSeenReportsCount(openReportsCount);
      try {
        window.localStorage.setItem("wavelibrary-seen-reports-v1", String(openReportsCount));
      } catch {
        // Ignore storage errors.
      }
    }
  }, [communityOpen, communityTab, isAdmin, openReportsCount, seenReportsCount]);

  const unseenReportsCount = Math.max(0, openReportsCount - seenReportsCount);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (
        communityTab !== "all" &&
        communityTab !== "artists" &&
        communityTab !== "moderation" &&
        p.category !== communityTab
      ) {
        return false;
      }
      if (communityTab === "request" && requestStatusFilter !== "all") {
        if ((p.request_status ?? "open") !== requestStatusFilter) return false;
      }
      if (!q) return true;
      const authorName = authors.get(p.author_id)?.display_name ?? "";
      const attached = p.track_id ? (tracksById.get(p.track_id)?.title ?? "") : "";
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        authorName.toLowerCase().includes(q) ||
        attached.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === "popular") {
        return b.likes_count - a.likes_count || b.comments_count - a.comments_count;
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [posts, communityTab, requestStatusFilter, searchQuery, sortBy, authors, tracksById]);

  const filteredReports = useMemo(() => {
    if (reportFilter === "all") return reports;
    return reports.filter((r) => r.status === reportFilter);
  }, [reports, reportFilter]);

  const hasNewByTab = useMemo(() => {
    const out = { all: false, showcase: false, request: false, tips: false, general: false };
    const since = seenSnapshot || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    for (const p of posts) {
      if (p.created_at > since) {
        out.all = true;
        out[p.category] = true;
      }
    }
    return out;
  }, [posts, seenSnapshot]);

  if (!communityOpen) return null;

  function requireSignInPrompt(actionText: string) {
    setNotice(`Sign in or create an account in Musician Studio to ${actionText}.`);
    setStudioOpen(true);
  }

  function openNewPost(defaultCat?: CommunityCategory) {
    if (!signedIn || !userId) {
      requireSignInPrompt("publish a community post");
      return;
    }
    if (migrationMissing) {
      setError(
        "Apply supabase/migrations/20261222150000_community_hub.sql first to enable posting."
      );
      return;
    }
    setEditingPost(null);
    const derived: CommunityCategory =
      defaultCat ??
      (communityTab === "showcase" ||
      communityTab === "request" ||
      communityTab === "tips" ||
      communityTab === "general"
        ? communityTab
        : "showcase");
    setPostCategory(derived);
    setPostTitle("");
    setPostBody("");
    setPostTrackId("none");
    clearSelectedPhoto();
    setExistingImagePath(null);
    setPostError("");
    setComposerOpen(true);
  }

  function openEditPost(post: PostWithMeta) {
    setEditingPost(post);
    setPostCategory(post.category);
    setPostTitle(post.title);
    setPostBody(post.body);
    setPostTrackId(post.track_id ?? "none");
    clearSelectedPhoto();
    setExistingImagePath(post.image_path ?? null);
    setPostError("");
    setComposerOpen(true);
  }

  function clearSelectedPhoto() {
    if (postImagePreviewUrl) URL.revokeObjectURL(postImagePreviewUrl);
    setPostImagePreviewUrl(null);
    setPostImageFile(null);
  }

  function handlePostPhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    try {
      validateCommunityImage(file);
      if (postImagePreviewUrl) URL.revokeObjectURL(postImagePreviewUrl);
      setPostImageFile(file);
      setPostImagePreviewUrl(URL.createObjectURL(file));
      setPostError("");
    } catch (err) {
      setPostError(errorText(err));
    }
  }

  async function onSavePost(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!userId || postBusy) return;
    setPostError("");

    const trimmedTitle = postTitle.trim();
    const trimmedBody = postBody.trim();
    const trackId = postTrackId === "none" ? null : postTrackId;
    const willHavePhoto = Boolean(postImageFile || existingImagePath);
    if (!trimmedTitle && !trimmedBody && !willHavePhoto && !trackId) {
      setPostError("Add text, a title, a photo, or attach a track before posting.");
      return;
    }

    setPostBusy(true);
    try {
      const targetPostId = editingPost?.id ?? crypto.randomUUID();
      let nextImagePath: string | null = existingImagePath;
      const oldImagePath = editingPost?.image_path ?? null;

      if (postImageFile) {
        nextImagePath = await uploadCommunityImage(userId, targetPostId, postImageFile);
      }

      if (editingPost) {
        const updated = await updateCommunityPost(editingPost.id, {
          category: postCategory,
          title: trimmedTitle,
          body: trimmedBody,
          image_path: nextImagePath,
          track_id: trackId,
        });
        if (oldImagePath && oldImagePath !== nextImagePath) {
          await removeCommunityImage(oldImagePath);
        }
        setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        setNotice("Post updated.");
      } else {
        const created = await createCommunityPost({
          id: targetPostId,
          author_id: userId,
          category: postCategory,
          title: trimmedTitle,
          body: trimmedBody,
          image_path: nextImagePath,
          track_id: trackId,
        });
        setPosts((prev) => [created, ...prev]);
        if (displayName) {
          setAuthors((prev) => {
            const next = new Map(prev);
            if (!next.has(userId)) {
              next.set(userId, {
                id: userId,
                display_name: displayName,
                avatar_path: null,
                avatarUrl,
                verified: false,
              });
            }
            return next;
          });
        }
        setNotice("Post published to the community!");
      }
      clearSelectedPhoto();
      setExistingImagePath(null);
      setComposerOpen(false);
      setEditingPost(null);
    } catch (err) {
      setPostError(errorText(err));
    } finally {
      setPostBusy(false);
    }
  }

  async function handleLike(post: PostWithMeta) {
    if (!signedIn || !userId) {
      requireSignInPrompt("like posts");
      return;
    }
    const alreadyLiked = likedIds.has(post.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (alreadyLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, likes_count: Math.max(0, p.likes_count + (alreadyLiked ? -1 : 1)) }
          : p
      )
    );
    try {
      await toggleCommunityPostLike(post.id, userId, alreadyLiked);
    } catch (err) {
      // Revert optimistic state on error
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (alreadyLiked) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likes_count: post.likes_count } : p))
      );
      setError(errorText(err));
    }
  }

  async function toggleComments(postId: string) {
    const isOpen = expandedPostIds.has(postId);
    setExpandedPostIds((prev) => {
      const next = new Set(prev);
      if (isOpen) next.delete(postId);
      else next.add(postId);
      return next;
    });
    if (isOpen || commentsByPost.has(postId)) return;

    setCommentsLoading((prev) => new Set(prev).add(postId));
    try {
      const res = await fetchPostComments(postId);
      setCommentsByPost((prev) => {
        const next = new Map(prev);
        next.set(postId, res.comments);
        return next;
      });
      setAuthors((prev) => {
        const next = new Map(prev);
        for (const [k, v] of res.authors) next.set(k, v);
        return next;
      });
      if (res.comments.length > 0) {
        const rx = await fetchCommentReactions(
          res.comments.map((c) => c.id),
          userId
        );
        setCommentReactionCounts((prev) => {
          const next = new Map(prev);
          for (const [k, v] of rx.counts) next.set(k, v);
          return next;
        });
        setCommentUserReactions((prev) => {
          const next = new Map(prev);
          for (const [k, v] of rx.mine) next.set(k, v);
          return next;
        });
        if (!rx.available) setReactionsAvailable(false);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCommentsLoading((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
    }
  }

  function applyOptimisticSingleReaction(
    setCounts: typeof setPostReactionCounts,
    setMine: typeof setPostUserReactions,
    targetId: string,
    previousReaction: CommunityReaction | null,
    nextReaction: CommunityReaction | null
  ) {
    setMine((prev) => {
      const next = new Map(prev);
      if (nextReaction) next.set(targetId, new Set([nextReaction]));
      else next.delete(targetId);
      return next;
    });
    setCounts((prev) => {
      const next = new Map(prev);
      const obj = { ...(next.get(targetId) ?? {}) };
      if (previousReaction) {
        const curPrev = obj[previousReaction] ?? 0;
        const dec = Math.max(0, curPrev - 1);
        if (dec === 0) delete obj[previousReaction];
        else obj[previousReaction] = dec;
      }
      if (nextReaction) {
        obj[nextReaction] = (obj[nextReaction] ?? 0) + 1;
      }
      next.set(targetId, obj);
      return next;
    });
  }

  async function handlePostReaction(postId: string, reaction: CommunityReaction) {
    if (!signedIn || !userId) {
      requireSignInPrompt("react to posts");
      return;
    }
    if (!reactionsAvailable) {
      setError(
        "Apply supabase/migrations/20261222154500_fix_reply_and_single_reaction.sql to enable reactions."
      );
      return;
    }
    const existingSet = postUserReactions.get(postId);
    const previousReaction: CommunityReaction | null =
      existingSet && existingSet.size > 0 ? (Array.from(existingSet)[0] ?? null) : null;
    const nextReaction: CommunityReaction | null =
      previousReaction === reaction ? null : reaction;

    applyOptimisticSingleReaction(
      setPostReactionCounts,
      setPostUserReactions,
      postId,
      previousReaction,
      nextReaction
    );
    try {
      await togglePostReaction(postId, userId, reaction, previousReaction);
    } catch (err) {
      applyOptimisticSingleReaction(
        setPostReactionCounts,
        setPostUserReactions,
        postId,
        nextReaction,
        previousReaction
      );
      setError(errorText(err));
    }
  }

  async function handleCommentReaction(commentId: string, reaction: CommunityReaction) {
    if (!signedIn || !userId) {
      requireSignInPrompt("react to replies");
      return;
    }
    if (!reactionsAvailable) {
      setError(
        "Apply supabase/migrations/20261222154500_fix_reply_and_single_reaction.sql to enable reactions."
      );
      return;
    }
    const existingSet = commentUserReactions.get(commentId);
    const previousReaction: CommunityReaction | null =
      existingSet && existingSet.size > 0 ? (Array.from(existingSet)[0] ?? null) : null;
    const nextReaction: CommunityReaction | null =
      previousReaction === reaction ? null : reaction;

    applyOptimisticSingleReaction(
      setCommentReactionCounts,
      setCommentUserReactions,
      commentId,
      previousReaction,
      nextReaction
    );
    try {
      await toggleCommentReaction(commentId, userId, reaction, previousReaction);
    } catch (err) {
      applyOptimisticSingleReaction(
        setCommentReactionCounts,
        setCommentUserReactions,
        commentId,
        nextReaction,
        previousReaction
      );
      setError(errorText(err));
    }
  }

  async function handleAddComment(postId: string) {
    if (!signedIn || !userId) {
      requireSignInPrompt("comment on discussions");
      return;
    }
    const text = (commentDrafts[postId] ?? "").trim();
    if (!text) return;
    setCommentBusyId(postId);
    setError("");
    try {
      const created = await addPostComment({ post_id: postId, author_id: userId, body: text });
      setCommentsByPost((prev) => {
        const next = new Map(prev);
        next.set(postId, [...(next.get(postId) ?? []), created]);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCommentBusyId(null);
    }
  }

  async function handleTogglePin(post: PostWithMeta) {
    if (!isAdmin) return;
    setError("");
    try {
      const updated = await updateCommunityPost(post.id, { pinned: !post.pinned });
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNotice(updated.pinned ? "Post pinned to top." : "Post unpinned.");
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function handleToggleFulfilled(post: PostWithMeta) {
    setError("");
    const nextStatus = post.request_status === "fulfilled" ? "open" : "fulfilled";
    try {
      const updated = await updateCommunityPost(post.id, { request_status: nextStatus });
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setNotice(
        nextStatus === "fulfilled" ? "Request marked as fulfilled." : "Request reopened."
      );
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function handleFollow(artistId: string) {
    if (!signedIn || !userId) {
      requireSignInPrompt("follow artists");
      return;
    }
    if (!followsAvailable) {
      setError(
        "Apply supabase/migrations/20261222150000_community_hub.sql to enable artist follows."
      );
      return;
    }
    const currentlyFollowing = followingIds.has(artistId);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (currentlyFollowing) next.delete(artistId);
      else next.add(artistId);
      return next;
    });
    setFollowerCounts((prev) => {
      const next = new Map(prev);
      const cur = next.get(artistId) ?? 0;
      next.set(artistId, Math.max(0, cur + (currentlyFollowing ? -1 : 1)));
      return next;
    });
    try {
      await toggleArtistFollow(artistId, userId, currentlyFollowing);
    } catch (err) {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (currentlyFollowing) next.add(artistId);
        else next.delete(artistId);
        return next;
      });
      setFollowerCounts((prev) => {
        const next = new Map(prev);
        const cur = next.get(artistId) ?? 0;
        next.set(artistId, Math.max(0, cur + (currentlyFollowing ? 1 : -1)));
        return next;
      });
      setError(errorText(err));
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setError("");
    try {
      if (deleteTarget.kind === "post") {
        await deleteCommunityPost(deleteTarget.item.id, deleteTarget.item.image_path);
        setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.item.id));
        setNotice("Post deleted.");
      } else {
        await deletePostComment(deleteTarget.item.id);
        setCommentsByPost((prev) => {
          const next = new Map(prev);
          const list = (next.get(deleteTarget.postId) ?? []).filter(
            (c) => c.id !== deleteTarget.item.id
          );
          next.set(deleteTarget.postId, list);
          return next;
        });
        setPosts((prev) =>
          prev.map((p) =>
            p.id === deleteTarget.postId
              ? { ...p, comments_count: Math.max(0, p.comments_count - 1) }
              : p
          )
        );
        setNotice("Reply deleted.");
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeleteBusy(false);
    }
  }

  async function onSubmitReport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!userId || !reportTarget || reportBusy) return;
    setReportBusy(true);
    setError("");
    try {
      await submitCommunityReport({
        reporter_id: userId,
        post_id: reportTarget.postId,
        comment_id: reportTarget.commentId,
        reason: reportReason,
        details: reportDetails,
      });
      setReportTarget(null);
      setReportDetails("");
      setReportReason("spam");
      setNotice("Report submitted for administrator review. Thank you.");
      if (isAdmin) void loadData(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setReportBusy(false);
    }
  }

  async function handleReportAction(reportId: string, status: CommunityReportStatus) {
    setError("");
    try {
      await resolveCommunityReport(reportId, status);
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
      setNotice(`Report marked ${status}.`);
    } catch (err) {
      setError(errorText(err));
    }
  }

  const navItems: Array<{
    id: CommunityTab;
    label: string;
    icon: typeof Users;
    badge?: number;
    hasNew?: boolean;
  }> = [
    {
      id: "all",
      label: "All Discussions",
      icon: MessageSquare,
      badge: categoryCounts.all,
      hasNew: hasNewByTab.all && !clearedTabs.has("all"),
    },
    {
      id: "showcase",
      label: "Showcase",
      icon: Sparkles,
      badge: categoryCounts.showcase,
      hasNew: hasNewByTab.showcase && !clearedTabs.has("showcase"),
    },
    {
      id: "request",
      label: "Track Requests",
      icon: HelpCircle,
      badge: categoryCounts.request,
      hasNew: hasNewByTab.request && !clearedTabs.has("request"),
    },
    {
      id: "tips",
      label: "Tips & Tools",
      icon: Lightbulb,
      badge: categoryCounts.tips,
      hasNew: hasNewByTab.tips && !clearedTabs.has("tips"),
    },
    {
      id: "general",
      label: "General",
      icon: Music2,
      badge: categoryCounts.general,
      hasNew: hasNewByTab.general && !clearedTabs.has("general"),
    },
    { id: "artists", label: "Creators", icon: Users, badge: directoryArtists.length },
    ...(isAdmin
      ? [
          {
            id: "moderation" as const,
            label: "Moderation",
            icon: ShieldAlert,
            badge: unseenReportsCount,
            hasNew: unseenReportsCount > 0 && !clearedTabs.has("moderation"),
          },
        ]
      : []),
  ];

  function renderNavList(compact: boolean) {
    return (
      <nav aria-label="Community sections" className="grid gap-1 px-2">
        {navItems.map((item) => {
          const active = communityTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCommunityTab(item.id);
                setClearedTabs((prev) => new Set(prev).add(item.id));
                if (item.id === "moderation") {
                  setSeenReportsCount(openReportsCount);
                  try {
                    window.localStorage.setItem(
                      "wavelibrary-seen-reports-v1",
                      String(openReportsCount)
                    );
                  } catch {
                    // Ignore storage errors.
                  }
                }
                setMobileMenuOpen(false);
              }}
              aria-current={active ? "page" : undefined}
              title={compact ? item.label : undefined}
              className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                active
                  ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_25%,transparent)]"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              } ${compact ? "justify-center px-0" : ""}`}
            >
              <span className="relative shrink-0">
                <item.icon className="size-4" aria-hidden="true" />
                {compact && item.hasNew && (
                  <span
                    className={`absolute -right-1 -top-1 size-2 rounded-full ring-2 ring-card ${
                      item.id === "moderation" ? "bg-destructive" : "bg-sky-400"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </span>
              {!compact && (
                <>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hasNew && item.id !== "moderation" && (
                    <span
                      className="size-2 shrink-0 rounded-full bg-sky-400"
                      aria-label="New activity"
                      title="New activity"
                    />
                  )}
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                        item.id === "moderation"
                          ? "bg-destructive/15 text-destructive"
                          : active
                            ? "bg-primary/20 text-primary"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>
    );
  }

  function renderAuthorRow(authorId: string, timestamp: string) {
    const badge = authors.get(authorId);
    const name = badge?.display_name || "WaveLibrary Member";
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        {badge?.avatarUrl ? (
          <img
            src={badge.avatarUrl}
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-primary">
            <UserRound className="size-4" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-foreground">{name}</span>
            {badge?.verified && (
              <BadgeCheck className="size-3.5 shrink-0 text-primary" aria-label="Verified artist" />
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">{formatDate(timestamp)}</p>
        </div>
      </div>
    );
  }

  const pageMeta: Record<CommunityTab, { eyebrow: string; title: string; intro: string }> = {
    all: {
      eyebrow: "Community",
      title: "Creator community",
      intro: "Share tracks, request custom moods, exchange tips, and connect with WaveLibrary artists.",
    },
    showcase: {
      eyebrow: "Showcase",
      title: "Track showcase",
      intro: "Share published music from WaveLibrary and gather constructive feedback from fellow creators.",
    },
    request: {
      eyebrow: "Requests",
      title: "Track requests",
      intro: "Looking for a specific vibe, BPM, or mood? Post a request for musicians to pick up.",
    },
    tips: {
      eyebrow: "Tips & Tools",
      title: "Production tips & AI workflows",
      intro: "Share mixing notes, licensing advice, prompt craft, and video editing music tips.",
    },
    general: {
      eyebrow: "General",
      title: "General discussions",
      intro: "Introductions, project wins, announcements, and open conversation.",
    },
    artists: {
      eyebrow: "Directory",
      title: "Creators & artists",
      intro: "Discover featured WaveLibrary musicians, check stats, and follow favorites.",
    },
    moderation: {
      eyebrow: "Admin Only",
      title: "Moderation queue",
      intro: "Review reported posts and comments to keep the community safe and rights-compliant.",
    },
  };

  const activeMeta = pageMeta[communityTab];

  return (
    <div
      className={`fixed inset-x-0 bottom-0 top-16 z-[45] overflow-y-auto bg-background ${
        mode === "bar" ? "pb-28 md:pb-24" : "pb-10"
      }`}
      role="region"
      aria-label="WaveLibrary Community"
    >
      {/* Compact workspace action bar below global Header */}
      <div className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close community menu" : "Open community menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`${adminOutline} h-8 px-3 text-xs md:hidden`}
            >
              {mobileMenuOpen ? <X className="size-3.5" /> : <Menu className="size-3.5" />}
              Menu
            </button>
            <button
              type="button"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setSidebarCollapsed((v) => !v)}
              className={`${adminOutline} hidden h-8 px-3 text-xs md:inline-flex`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="size-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-3.5" aria-hidden="true" />
              )}
              <span>{sidebarCollapsed ? "Expand" : "Community"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openNewPost()}
              className={`${adminButton} h-8 px-3.5 text-xs`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New post</span>
              <span className="sm:hidden">Post</span>
            </button>
            <button
              type="button"
              onClick={() => setCommunityOpen(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Back</span>
              <span className="sm:hidden">Close</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {mobileMenuOpen && (
          <div className="mb-5 rounded-2xl border border-border bg-card py-4 shadow-card md:hidden">
            <div className="mb-3 flex items-center gap-2.5 border-b border-border px-4 pb-3">
              <LogoMark className="size-7" />
              <span className="font-display text-sm font-semibold">WaveLibrary Community</span>
            </div>
            {renderNavList(false)}
          </div>
        )}

        <div
          className={`grid items-start gap-6 lg:gap-8 ${
            sidebarCollapsed
              ? "grid-cols-1 md:grid-cols-[68px_minmax(0,1fr)]"
              : "grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]"
          }`}
        >
          {/* Left sidebar */}
          <aside className="sticky top-16 hidden rounded-2xl border border-border bg-card py-4 shadow-card/50 md:block">
            <div
              className={`mb-3 flex items-center gap-3 border-b border-border px-4 pb-4 ${
                sidebarCollapsed ? "justify-center px-2" : ""
              }`}
            >
              <LogoMark className="size-8 shrink-0" />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-foreground">
                    WaveLibrary <span className="text-primary">Hub</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Creator community</p>
                </div>
              )}
            </div>
            {renderNavList(sidebarCollapsed)}
          </aside>

          {/* Main content + optional right rail */}
          <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <main className="min-w-0">
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                    {activeMeta.eyebrow}
                  </p>
                  <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    {activeMeta.title}
                  </h1>
                  <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                    {activeMeta.intro}
                  </p>
                </div>
                {communityTab !== "artists" && communityTab !== "moderation" && (
                  <button
                    type="button"
                    onClick={() => openNewPost()}
                    className={`${adminButton} shrink-0`}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Start discussion
                  </button>
                )}
              </div>

              {migrationMissing && (
                <AlertBanner tone="warning" className="mb-5">
                  To activate persistent posts, comments, likes, follows, and reports, run{" "}
                  <code className="font-mono">
                    supabase/migrations/20261222150000_community_hub.sql
                  </code>{" "}
                  in Supabase SQL Editor. The <strong>Creators</strong> directory still works
                  immediately from your live published catalog.
                </AlertBanner>
              )}

              {error && (
                <AlertBanner tone="error" className="mb-5">
                  {error}
                </AlertBanner>
              )}
              {notice && (
                <AlertBanner tone="success" className="mb-5">
                  {notice}
                </AlertBanner>
              )}

              {loading ? (
                <div className="space-y-4">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="rounded-2xl border border-border bg-card p-5">
                      <div className="flex items-center gap-3">
                        <div className="size-8 animate-pulse rounded-full bg-muted" />
                        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                      </div>
                      <div className="mt-4 h-5 w-2/3 animate-pulse rounded bg-muted" />
                      <div className="mt-2 h-14 w-full animate-pulse rounded bg-muted" />
                    </div>
                  ))}
                </div>
              ) : communityTab === "artists" ? (
                <>
                  <div className="relative mb-5">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      value={artistSearch}
                      onChange={(e) => setArtistSearch(e.target.value)}
                      placeholder="Search creators by name or bio…"
                      aria-label="Search creators"
                      className={`${adminInput} pl-10`}
                    />
                  </div>

                  {filteredArtists.length === 0 ? (
                    <EmptyState
                      title="No creators found"
                      description="Once artists publish tracks or create a profile in Musician Studio, they appear here."
                    />
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {filteredArtists.map((artist) => {
                        const isFollowing =
                          artist.userId !== null && followingIds.has(artist.userId);
                        const isSelf = artist.userId !== null && artist.userId === userId;
                        return (
                          <article key={artist.key} className={`${adminCard} flex flex-col gap-4`}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                {artist.avatarUrl ? (
                                  <img
                                    src={artist.avatarUrl}
                                    alt={artist.displayName}
                                    width={48}
                                    height={48}
                                    className="size-12 shrink-0 rounded-full border border-border object-cover"
                                  />
                                ) : (
                                  <span className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-secondary text-primary">
                                    <UserRound className="size-5" aria-hidden="true" />
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <h2 className="truncate font-display text-base font-semibold text-foreground">
                                      {artist.displayName}
                                    </h2>
                                    {artist.verified && (
                                      <BadgeCheck
                                        className="size-4 shrink-0 text-primary"
                                        aria-label="Verified artist"
                                      />
                                    )}
                                  </div>
                                  <p className="text-xs text-muted-foreground">
                                    {artist.trackCount} {artist.trackCount === 1 ? "track" : "tracks"}
                                    {artist.followers > 0
                                      ? ` · ${artist.followers.toLocaleString("en-US")} ${
                                          artist.followers === 1 ? "follower" : "followers"
                                        }`
                                      : ""}
                                  </p>
                                </div>
                              </div>

                              {artist.userId && !isSelf && (
                                <button
                                  type="button"
                                  onClick={() => void handleFollow(artist.userId!)}
                                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                                    isFollowing
                                      ? "border-primary/40 bg-primary/15 text-primary"
                                      : "border-border bg-background text-foreground hover:border-primary/50"
                                  }`}
                                >
                                  {isFollowing ? (
                                    <>
                                      <UserCheck className="size-3.5" aria-hidden="true" />
                                      Following
                                    </>
                                  ) : (
                                    <>
                                      <UserPlus className="size-3.5" aria-hidden="true" />
                                      Follow
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {artist.bio && (
                              <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                                {artist.bio}
                              </p>
                            )}

                            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
                              <span className="tabular-nums">
                                {artist.totalPlays.toLocaleString("en-US")} plays ·{" "}
                                {artist.totalDownloads.toLocaleString("en-US")} downloads
                              </span>
                              <div className="flex items-center gap-2">
                                {artist.websiteUrl && (
                                  <a
                                    href={artist.websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-primary"
                                    aria-label={`${artist.displayName} website`}
                                  >
                                    <ExternalLink className="size-3.5" aria-hidden="true" />
                                  </a>
                                )}
                                {artist.youtubeUrl && (
                                  <a
                                    href={artist.youtubeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium hover:text-primary"
                                  >
                                    YouTube
                                  </a>
                                )}
                                {artist.spotifyUrl && (
                                  <a
                                    href={artist.spotifyUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium hover:text-primary"
                                  >
                                    Spotify
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openArtistProfile(artist.displayName)}
                                  className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary"
                                >
                                  View profile
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : communityTab === "moderation" && isAdmin ? (
                <>
                  <div className="mb-4 flex flex-wrap gap-2">
                    {(["open", "resolved", "dismissed", "all"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReportFilter(st)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                          reportFilter === st
                            ? "border-primary/40 bg-primary/15 text-primary"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  {filteredReports.length === 0 ? (
                    <EmptyState
                      title="Moderation queue is clear"
                      description="No community reports match this filter."
                    />
                  ) : (
                    <div className="space-y-3">
                      {filteredReports.map((rep) => (
                        <div key={rep.id} className={adminCard}>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                                <Flag className="size-3" aria-hidden="true" />
                                {COMMUNITY_REPORT_LABELS[rep.reason]}
                              </span>
                              <p className="mt-2 text-xs text-muted-foreground">
                                Target:{" "}
                                {rep.comment_id
                                  ? `Comment ${rep.comment_id.slice(0, 8)}`
                                  : `Post ${rep.post_id?.slice(0, 8) ?? ""}`}{" "}
                                · {formatDate(rep.created_at)} ·{" "}
                                <span className="capitalize">{rep.status}</span>
                              </p>
                              {rep.details && (
                                <p className="mt-2 text-sm text-foreground">{rep.details}</p>
                              )}
                            </div>
                            {rep.status === "open" && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleReportAction(rep.id, "resolved")}
                                  className="inline-flex h-8 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                                >
                                  <CheckCircle2 className="size-3.5" />
                                  Resolve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleReportAction(rep.id, "dismissed")}
                                  className={`${adminOutline} h-8 px-3 text-xs`}
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Feed controls */}
                  <div className="mb-5 flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search discussions, tracks, creators…"
                        aria-label="Search community discussions"
                        className={`${adminInput} pl-10`}
                      />
                    </div>
                    <Select
                      value={sortBy}
                      onValueChange={(v) => setSortBy(v as "latest" | "popular")}
                    >
                      <SelectTrigger aria-label="Sort posts" className="h-11 w-full rounded-xl bg-card sm:w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="latest">Latest</SelectItem>
                        <SelectItem value="popular">Most liked</SelectItem>
                      </SelectContent>
                    </Select>
                    {communityTab === "request" && (
                      <Select
                        value={requestStatusFilter}
                        onValueChange={(v) =>
                          setRequestStatusFilter(v as "all" | "open" | "fulfilled")
                        }
                      >
                        <SelectTrigger aria-label="Request status" className="h-11 w-full rounded-xl bg-card sm:w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All requests</SelectItem>
                          <SelectItem value="open">Open</SelectItem>
                          <SelectItem value="fulfilled">Fulfilled</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  {filteredPosts.length === 0 ? (
                    <EmptyState
                      title="No discussions yet"
                      description={
                        searchQuery.trim()
                          ? "Try clearing your search to browse more community posts."
                          : "Start the conversation by sharing a track showcase, request, or production tip."
                      }
                      action={
                        <button
                          type="button"
                          onClick={() => openNewPost()}
                          className={adminButton}
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          Create the first post
                        </button>
                      }
                    />
                  ) : (
                    <div className="space-y-4">
                      {filteredPosts.map((post) => {
                        const liked = likedIds.has(post.id);
                        const canManage = isAdmin || (userId !== null && post.author_id === userId);
                        const attachedTrack = post.track_id ? tracksById.get(post.track_id) : undefined;
                        const trackPlaying =
                          Boolean(attachedTrack && current?.id === attachedTrack.id && isPlaying);
                        const commentsOpen = expandedPostIds.has(post.id);
                        const postComments = commentsByPost.get(post.id) ?? [];
                        const isLoadingComments = commentsLoading.has(post.id);

                        return (
                          <article key={post.id} className={adminCard}>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              {renderAuthorRow(post.author_id, post.created_at)}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {post.pinned && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                                    <Pin className="size-3" aria-hidden="true" />
                                    Pinned
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${categoryBadgeClass(
                                    post.category
                                  )}`}
                                >
                                  {COMMUNITY_CATEGORY_LABELS[post.category]}
                                </span>
                                {post.category === "request" && (
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                                      post.request_status === "fulfilled"
                                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                        : "border-sky-500/30 bg-sky-500/10 text-sky-300"
                                    }`}
                                  >
                                    {post.request_status ?? "open"}
                                  </span>
                                )}
                              </div>
                            </div>

                            {post.title.trim() && (
                              <h2 className="mt-4 font-display text-lg font-semibold text-foreground">
                                {post.title}
                              </h2>
                            )}
                            {post.body.trim() && (
                              <p
                                className={`${
                                  post.title.trim() ? "mt-2" : "mt-4"
                                } whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground`}
                              >
                                {post.body}
                              </p>
                            )}

                            {post.image_path && communityImagePublicUrl(post.image_path) && (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(communityImagePublicUrl(post.image_path))}
                                className="mt-4 block w-full overflow-hidden rounded-xl border border-border bg-background/40"
                                aria-label="View photo full size"
                              >
                                <img
                                  src={communityImagePublicUrl(post.image_path)!}
                                  alt={post.title || "Community photo"}
                                  loading="lazy"
                                  className="max-h-[460px] w-full cursor-zoom-in object-cover transition-transform duration-200 hover:scale-[1.01]"
                                />
                              </button>
                            )}

                            {attachedTrack && (
                              <div className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
                                <Link
                                  to="/music/$slug"
                                  params={{ slug: attachedTrack.slug }}
                                  onClick={() => setCommunityOpen(false)}
                                  aria-label={`View ${attachedTrack.title}`}
                                  className="shrink-0 overflow-hidden rounded-lg transition-transform hover:scale-105"
                                >
                                  <Cover
                                    url={attachedTrack.coverUrl ?? null}
                                    title={attachedTrack.title}
                                    size="md"
                                  />
                                </Link>
                                <div className="min-w-0 flex-1">
                                  <Link
                                    to="/music/$slug"
                                    params={{ slug: attachedTrack.slug }}
                                    onClick={() => setCommunityOpen(false)}
                                    className="block truncate text-sm font-medium text-foreground hover:text-primary"
                                  >
                                    {attachedTrack.title}
                                  </Link>
                                  <p className="truncate text-xs text-muted-foreground">
                                    {attachedTrack.artist} · {attachedTrack.genre}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={!attachedTrack.audioUrl}
                                  onClick={() => toggle(attachedTrack)}
                                  aria-label={
                                    trackPlaying
                                      ? `Pause ${attachedTrack.title}`
                                      : `Play ${attachedTrack.title}`
                                  }
                                  className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-primary-foreground transition-transform hover:scale-105 disabled:opacity-40"
                                >
                                  {trackPlaying ? (
                                    <Pause className="size-4" aria-hidden="true" />
                                  ) : (
                                    <Play className="size-4 translate-x-[1px]" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            )}

                            {/* Post actions */}
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleLike(post)}
                                  aria-pressed={liked}
                                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-medium transition-colors ${
                                    liked
                                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  <Heart
                                    className={`size-3.5 ${liked ? "fill-current" : ""}`}
                                    aria-hidden="true"
                                  />
                                  <span className="tabular-nums">{post.likes_count}</span>
                                </button>
                                <ReactionBar
                                  counts={postReactionCounts.get(post.id)}
                                  mine={postUserReactions.get(post.id)}
                                  onReact={(reaction) => void handlePostReaction(post.id, reaction)}
                                  pickerOpen={openPickerKey === `post:${post.id}`}
                                  onTogglePicker={() =>
                                    setOpenPickerKey((cur) =>
                                      cur === `post:${post.id}` ? null : `post:${post.id}`
                                    )
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() => void toggleComments(post.id)}
                                  aria-expanded={commentsOpen}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background/50 px-3 font-medium text-muted-foreground transition-colors hover:text-foreground"
                                >
                                  <MessageSquare className="size-3.5" aria-hidden="true" />
                                  <span className="tabular-nums">{post.comments_count}</span>
                                  <span>{post.comments_count === 1 ? "reply" : "replies"}</span>
                                </button>
                                {canManage && post.category === "request" && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleFulfilled(post)}
                                    className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-background/50 px-3 font-medium text-muted-foreground hover:border-emerald-500/40 hover:text-emerald-300"
                                  >
                                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                    {post.request_status === "fulfilled"
                                      ? "Reopen"
                                      : "Mark fulfilled"}
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePin(post)}
                                    aria-label={post.pinned ? "Unpin post" : "Pin post"}
                                    title={post.pinned ? "Unpin post" : "Pin post"}
                                    className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-primary"
                                  >
                                    {post.pinned ? (
                                      <PinOff className="size-3.5" aria-hidden="true" />
                                    ) : (
                                      <Pin className="size-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                                {canManage && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditPost(post)}
                                      aria-label="Edit post"
                                      className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                                    >
                                      <Pencil className="size-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget({ kind: "post", item: post })}
                                      aria-label="Delete post"
                                      className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                    >
                                      <Trash2 className="size-3.5" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                                {signedIn && userId !== post.author_id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReportTarget({
                                        postId: post.id,
                                        commentId: null,
                                        label: post.title.trim() || post.body.trim().slice(0, 40) || "this post",
                                      })
                                    }
                                    aria-label="Report post"
                                    title="Report post"
                                    className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-amber-300"
                                  >
                                    <Flag className="size-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Comments thread */}
                            {commentsOpen && (
                              <div className="mt-4 space-y-3 border-t border-border pt-4">
                                {isLoadingComments ? (
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Loader2 className="size-3.5 animate-spin" />
                                    Loading replies…
                                  </div>
                                ) : postComments.length === 0 ? (
                                  <p className="text-xs text-muted-foreground">
                                    No replies yet. Be the first to share feedback!
                                  </p>
                                ) : (
                                  <div className="space-y-3">
                                    {postComments.map((c) => {
                                      const canDeleteComment =
                                        isAdmin || (userId !== null && c.author_id === userId);
                                      return (
                                        <div
                                          key={c.id}
                                          className="rounded-xl border border-border bg-background/50 p-3"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            {renderAuthorRow(c.author_id, c.created_at)}
                                            <div className="flex items-center gap-1">
                                              {canDeleteComment && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setDeleteTarget({
                                                      kind: "comment",
                                                      postId: post.id,
                                                      item: c,
                                                    })
                                                  }
                                                  aria-label="Delete reply"
                                                  className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                >
                                                  <Trash2 className="size-3" />
                                                </button>
                                              )}
                                              {signedIn && userId !== c.author_id && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setReportTarget({
                                                      postId: post.id,
                                                      commentId: c.id,
                                                      label: "this reply",
                                                    })
                                                  }
                                                  aria-label="Report reply"
                                                  className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-amber-300"
                                                >
                                                  <Flag className="size-3" />
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                                            {c.body}
                                          </p>
                                          <div className="mt-2.5 flex items-center gap-2">
                                            <ReactionBar
                                              compact
                                              showLikeButton
                                              counts={commentReactionCounts.get(c.id)}
                                              mine={commentUserReactions.get(c.id)}
                                              onReact={(reaction) =>
                                                void handleCommentReaction(c.id, reaction)
                                              }
                                              pickerOpen={openPickerKey === `comment:${c.id}`}
                                              onTogglePicker={() =>
                                                setOpenPickerKey((cur) =>
                                                  cur === `comment:${c.id}`
                                                    ? null
                                                    : `comment:${c.id}`
                                                )
                                              }
                                            />
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void handleAddComment(post.id);
                                  }}
                                  className="flex gap-2 pt-1"
                                >
                                  <input
                                    value={commentDrafts[post.id] ?? ""}
                                    onChange={(e) =>
                                      setCommentDrafts((prev) => ({
                                        ...prev,
                                        [post.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      signedIn ? "Write a helpful reply…" : "Sign in to reply…"
                                    }
                                    className={`${adminInput} h-9 text-xs`}
                                  />
                                  <button
                                    type="submit"
                                    disabled={commentBusyId === post.id}
                                    className={`${adminButton} h-9 shrink-0 px-3.5 text-xs`}
                                  >
                                    {commentBusyId === post.id ? (
                                      <Loader2 className="size-3.5 animate-spin" />
                                    ) : (
                                      <Send className="size-3.5" aria-hidden="true" />
                                    )}
                                    Reply
                                  </button>
                                </form>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </main>

            {/* Right rail */}
            <aside className="hidden space-y-5 xl:block">
              <div className={adminCard}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-foreground">
                    Top creators
                  </h2>
                  <button
                    type="button"
                    onClick={() => setCommunityTab("artists")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    See all
                  </button>
                </div>
                {directoryArtists.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No published creators yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {directoryArtists.slice(0, 5).map((a) => (
                      <li key={a.key} className="flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => openArtistProfile(a.displayName)}
                          className="flex min-w-0 items-center gap-2.5 text-left hover:text-primary"
                        >
                          {a.avatarUrl ? (
                            <img
                              src={a.avatarUrl}
                              alt=""
                              width={32}
                              height={32}
                              className="size-8 shrink-0 rounded-full border border-border object-cover"
                            />
                          ) : (
                            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-primary">
                              <UserRound className="size-4" aria-hidden="true" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-xs font-medium text-foreground">
                              <span className="truncate">{a.displayName}</span>
                              {a.verified && <BadgeCheck className="size-3 shrink-0 text-primary" />}
                            </p>
                            <p className="text-[11px] tabular-nums text-muted-foreground">
                              {a.trackCount} {a.trackCount === 1 ? "track" : "tracks"} ·{" "}
                              {a.totalDownloads.toLocaleString("en-US")} dl
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={adminCard}>
                <h2 className="font-display text-sm font-semibold text-foreground">
                  Community guidelines
                </h2>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
                  <li>• Keep feedback constructive and respectful.</li>
                  <li>• Disclose AI generation tools honestly when sharing music.</li>
                  <li>• Only link music you have rights to distribute.</li>
                  <li>• Report copyright or spam issues using the flag icon.</li>
                </ul>
                <Link
                  to="/copyright"
                  onClick={() => setCommunityOpen(false)}
                  className="mt-3 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Copyright & Takedown Policy →
                </Link>
              </div>

              <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
                <p className="font-display text-sm font-semibold text-foreground">
                  Share your own music
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Upload tracks in Musician Studio for review, set up your public artist profile,
                  and track plays and downloads.
                </p>
                <button
                  type="button"
                  onClick={() => setStudioOpen(true)}
                  className={`${adminButton} mt-4 h-9 w-full text-xs`}
                >
                  <Mic2 className="size-3.5" aria-hidden="true" />
                  Open Musician Studio
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Create / Edit Post dialog */}
      <AlertDialog
        open={composerOpen}
        onOpenChange={(open) => {
          if (!open && !postBusy) setComposerOpen(false);
        }}
      >
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-border bg-card sm:max-w-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {editingPost ? "Edit discussion" : "New community post"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Share feedback, showcase a published WaveLibrary track, request a mood, or trade
              production tips.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <form onSubmit={(e) => void onSavePost(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Category</label>
              <Select
                value={postCategory}
                onValueChange={(v) => setPostCategory(v as CommunityCategory)}
              >
                <SelectTrigger className="h-11 rounded-xl bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="showcase">Showcase</SelectItem>
                  <SelectItem value="request">Track Request</SelectItem>
                  <SelectItem value="tips">Tips & Tools</SelectItem>
                  <SelectItem value="general">General</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <label htmlFor="comm-title" className="mb-1.5 block text-xs font-medium">
                Title <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="comm-title"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Optional headline…"
                className={adminInput}
              />
            </div>

            <div>
              <label htmlFor="comm-body" className="mb-1.5 block text-xs font-medium">
                Details <span className="font-normal text-muted-foreground">(optional if photo or track attached)</span>
              </label>
              <textarea
                id="comm-body"
                rows={4}
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Write anything you'd like to share…"
                className={`${adminInput} h-auto py-3`}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium">
                Photo <span className="font-normal text-muted-foreground">(optional · JPG, PNG, WebP, GIF · max 8 MB)</span>
              </span>
              {(postImagePreviewUrl || existingImagePath) ? (
                <div className="relative overflow-hidden rounded-xl border border-border bg-background/60">
                  <img
                    src={postImagePreviewUrl ?? communityImagePublicUrl(existingImagePath) ?? ""}
                    alt="Selected post photo"
                    className="max-h-56 w-full object-cover"
                  />
                  <div className="absolute right-2 top-2 flex gap-1.5">
                    <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-border bg-background/85 px-3 text-xs font-medium text-foreground backdrop-blur hover:bg-secondary">
                      <ImagePlus className="size-3.5" aria-hidden="true" />
                      Replace
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handlePostPhotoPick}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        clearSelectedPhoto();
                        setExistingImagePath(null);
                      }}
                      aria-label="Remove photo"
                      className="grid size-8 place-items-center rounded-full border border-border bg-background/85 text-muted-foreground backdrop-blur hover:text-destructive"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background/50 px-4 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
                  <ImagePlus className="size-4 text-primary" aria-hidden="true" />
                  Upload photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handlePostPhotoPick}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {tracks.length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Attach a published WaveLibrary track (optional)
                </label>
                <Select value={postTrackId} onValueChange={setPostTrackId}>
                  <SelectTrigger className="h-11 rounded-xl bg-background">
                    <SelectValue placeholder="No track attached" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No track attached</SelectItem>
                    {tracks.slice(0, 60).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title} — {t.artist}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {postError && <AlertBanner tone="error">{postError}</AlertBanner>}

            <AlertDialogFooter>
              <AlertDialogCancel disabled={postBusy} className="rounded-full">
                Cancel
              </AlertDialogCancel>
              <button type="submit" disabled={postBusy} className={adminButton}>
                {postBusy && <Loader2 className="size-4 animate-spin" />}
                {postBusy ? "Saving…" : editingPost ? "Save changes" : "Publish post"}
              </button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {deleteTarget?.kind === "post" ? "this post" : "this reply"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action permanently removes the content from the community.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBusy} className="rounded-full">
              Cancel
            </AlertDialogCancel>
            <button
              type="button"
              disabled={deleteBusy}
              onClick={() => void confirmDelete()}
              className={adminDanger}
            >
              <Trash2 className="size-4" />
              {deleteBusy ? "Deleting…" : "Delete"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Report dialog */}
      <AlertDialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => {
          if (!open && !reportBusy) setReportTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Report {reportTarget?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              Reports go privately to WaveLibrary administrators for review.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form onSubmit={(e) => void onSubmitReport(e)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Reason</label>
              <Select
                value={reportReason}
                onValueChange={(v) => setReportReason(v as CommunityReportReason)}
              >
                <SelectTrigger className="h-11 rounded-xl bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(COMMUNITY_REPORT_LABELS) as CommunityReportReason[]).map(
                    (key) => (
                      <SelectItem key={key} value={key}>
                        {COMMUNITY_REPORT_LABELS[key]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="report-details" className="mb-1.5 block text-xs font-medium">
                Details (optional)
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share helpful context for the reviewer…"
                className={`${adminInput} h-auto py-2.5`}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={reportBusy} className="rounded-full">
                Cancel
              </AlertDialogCancel>
              <button type="submit" disabled={reportBusy} className={adminDanger}>
                <Flag className="size-4" />
                {reportBusy ? "Submitting…" : "Submit report"}
              </button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
      {/* Full-size photo lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[70] grid place-items-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close photo preview"
            className="absolute right-4 top-4 grid size-10 place-items-center rounded-full border border-white/20 bg-black/60 text-white hover:bg-white/15"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full-size community photo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
