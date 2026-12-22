import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileAudio,
  Headphones,
  KeyRound,
  Layers,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Radio,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserRound,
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
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import {
  fileExtension,
  formatFileSize,
  validateUpload,
} from "@/lib/admin-upload";
import {
  artistAvatarPublicUrl,
  deleteOwnSubmission,
  fetchOwnArtistProfile,
  fetchOwnSubmissions,
  upsertOwnArtistProfile,
  type ArtistProfile,
  type MusicianSubmissionRow,
} from "@/lib/community";
import {
  AdminHeading,
  AlertBanner,
  Cover,
  SourceBadge,
  StatusBadge,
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
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLibrary } from "./library-context";
import { usePlayer } from "./player-context";
import { MusicianBulkUploader } from "./MusicianBulkUploader";
import { MusicianTrackEditor } from "./MusicianTrackEditor";

type StudioView =
  | "overview"
  | "tracks"
  | "upload"
  | "edit"
  | "analytics"
  | "settings";

type TrackStatusFilter = "all" | "draft" | "submitted" | "published" | "rejected";
type SourceFilter = "all" | "original" | "ai_generated" | "licensed";

const chartConfig: ChartConfig = {
  play_count: {
    label: "Plays",
    color: "var(--chart-1)",
  },
  download_count: {
    label: "Downloads",
    color: "var(--chart-2)",
  },
};

function canEditStatus(status: string): boolean {
  return status === "draft" || status === "submitted" || status === "rejected";
}

function canDeleteStatus(status: string): boolean {
  return status === "draft" || status === "rejected";
}

function StudioSkeleton() {
  return (
    <div role="status" aria-label="Loading Musician Studio" className="space-y-6">
      <div className="space-y-2.5">
        <div className="h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-border bg-card p-5">
            <div className="mb-5 size-5 animate-pulse rounded bg-muted" />
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-8 w-16 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border bg-secondary/40 px-4 py-3.5">
          <div className="h-3.5 w-48 animate-pulse rounded bg-muted" />
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-4">
              <div className="size-12 shrink-0 animate-pulse rounded-lg bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-44 max-w-full animate-pulse rounded bg-muted" />
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
              </div>
              <div className="hidden h-6 w-20 animate-pulse rounded-full bg-muted sm:block" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading your studio…</span>
    </div>
  );
}

function StudioTrackTable({
  tracks,
  onEdit,
  onDelete,
  onOpenPublic,
}: {
  tracks: MusicianSubmissionRow[];
  onEdit: (track: MusicianSubmissionRow) => void;
  onDelete: (track: MusicianSubmissionRow) => void;
  onOpenPublic: () => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-card/30">
      <table className="w-full min-w-[980px] text-left text-xs">
        <caption className="sr-only">Your submitted and draft tracks</caption>
        <thead className="border-b border-border bg-secondary/50 text-[11px] uppercase tracking-wider text-muted-foreground">
          <tr>
            <th scope="col" className="w-16 whitespace-nowrap px-4 py-3.5 font-medium">
              Cover
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
              Track title
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
              Genre
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
              AI Status
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
              Status
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
              Plays
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
              Downloads
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-medium">
              Uploaded
            </th>
            <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {tracks.map((track) => {
            const editable = canEditStatus(track.status);
            const deletable = canDeleteStatus(track.status);
            const isPublished = track.status === "published";
            return (
              <tr key={track.id} className="transition-colors hover:bg-secondary/35">
                <td className="px-4 py-3.5">
                  <Cover url={track.coverUrl ?? null} title={track.title} size="md" />
                </td>
                <td className="max-w-[260px] px-4 py-3.5">
                  {editable ? (
                    <button
                      type="button"
                      onClick={() => onEdit(track)}
                      className="block max-w-full truncate text-left text-sm font-medium text-foreground transition-colors hover:text-primary"
                      title={track.title}
                    >
                      {track.title}
                    </button>
                  ) : (
                    <p
                      className="truncate text-sm font-medium text-foreground"
                      title={track.title}
                    >
                      {track.title}
                    </p>
                  )}
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {track.artist_name} · /{track.slug}
                  </p>
                  {track.review_notes && (
                    <p
                      className="mt-1.5 inline-flex max-w-full items-start gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[11px] leading-snug text-amber-200"
                      title={track.review_notes}
                    >
                      <MessageSquareText className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                      <span className="line-clamp-2">{track.review_notes}</span>
                    </p>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  {track.genre}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <SourceBadge
                    isAiGenerated={track.is_ai_generated}
                    source={track.content_source}
                  />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <StatusBadge status={track.status} />
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-foreground/90">
                  {track.play_count.toLocaleString("en-US")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-right font-medium tabular-nums text-foreground/90">
                  {track.download_count.toLocaleString("en-US")}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                  {new Date(track.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    {isPublished && (
                      <Link
                        to="/music/$slug"
                        params={{ slug: track.slug }}
                        onClick={onOpenPublic}
                        aria-label={`View ${track.title} live`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20"
                      >
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                        Live
                      </Link>
                    )}
                    {editable && (
                      <button
                        type="button"
                        aria-label={`Edit ${track.title}`}
                        onClick={() => onEdit(track)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary hover:text-primary"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit
                      </button>
                    )}
                    {deletable && (
                      <button
                        type="button"
                        aria-label={`Delete ${track.title}`}
                        onClick={() => onDelete(track)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                    {!isPublished && !editable && !deletable && (
                      <span className="text-[11px] text-muted-foreground">Read-only</span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function MusicianStudioDrawer() {
  const { studioOpen, setStudioOpen, cloudSynced } = useLibrary();
  const { mode } = usePlayer();
  const {
    userId: authUserId,
    email: authEmail,
    displayName: authDisplayName,
    avatarUrl: authAvatarUrl,
    refreshProfile,
    signOut,
  } = useAuth();

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authBusy, setAuthBusy] = useState(false);
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  const [view, setView] = useState<StudioView>("overview");
  const [statusFilter, setStatusFilter] = useState<TrackStatusFilter>("all");
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("single");
  const [editingTrack, setEditingTrack] = useState<MusicianSubmissionRow | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");

  const [loading, setLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [profile, setProfile] = useState<ArtistProfile | null>(null);
  const [submissions, setSubmissions] = useState<MusicianSubmissionRow[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<MusicianSubmissionRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [signOutBusy, setSignOutBusy] = useState(false);

  // Artist profile fields
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [youtubeLink, setYoutubeLink] = useState("");
  const [spotifyLink, setSpotifyLink] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [selectedAvatar, setSelectedAvatar] = useState<{ name: string; size: number } | null>(null);

  // Change password fields
  const [showPassword, setShowPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const loadAccountData = useCallback(async (uid: string, silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [profileRes, subRes] = await Promise.all([
        fetchOwnArtistProfile(uid),
        fetchOwnSubmissions(uid),
      ]);
      setMigrationMissing(profileRes.migrationMissing || subRes.migrationMissing);
      setProfile(profileRes.profile);
      setSubmissions(subRes.tracks);
      if (profileRes.profile) {
        setDisplayName(profileRes.profile.display_name);
        setBio(profileRes.profile.bio);
        setWebsiteUrl(profileRes.profile.website_url ?? "");
        setYoutubeLink(profileRes.profile.social_links?.["youtube"] ?? "");
        setSpotifyLink(profileRes.profile.social_links?.["spotify"] ?? "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your musician studio.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!studioOpen) return;
    if (authUserId) {
      setUserId(authUserId);
      setUserEmail(authEmail);
      void loadAccountData(authUserId);
      return;
    }
    void supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      setUserId(user?.id ?? null);
      setUserEmail(user?.email ?? null);
      if (user?.id) void loadAccountData(user.id);
    });
  }, [studioOpen, authUserId, authEmail, loadAccountData]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  useEffect(() => {
    if (!studioOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="alertdialog"], [role="listbox"]')) return;
      setStudioOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [studioOpen, setStudioOpen]);

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let submitted = 0;
    let rejected = 0;
    let aiTracks = 0;
    let originalTracks = 0;
    let licensedTracks = 0;
    let totalPlays = 0;
    let totalDownloads = 0;

    for (const t of submissions) {
      if (t.status === "published") published++;
      else if (t.status === "draft") draft++;
      else if (t.status === "submitted") submitted++;
      else if (t.status === "rejected") rejected++;

      if (t.is_ai_generated || t.content_source === "ai_generated") aiTracks++;
      else if (t.content_source === "licensed") licensedTracks++;
      else originalTracks++;

      totalPlays += t.play_count;
      totalDownloads += t.download_count;
    }

    return {
      total: submissions.length,
      published,
      draft,
      submitted,
      rejected,
      aiTracks,
      originalTracks,
      licensedTracks,
      totalPlays,
      totalDownloads,
    };
  }, [submissions]);

  const genres = useMemo(() => {
    const set = new Set<string>();
    for (const t of submissions) {
      if (t.genre.trim()) set.add(t.genre.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (genreFilter !== "all" && t.genre !== genreFilter) return false;
      if (sourceFilter === "ai_generated") {
        if (!t.is_ai_generated && t.content_source !== "ai_generated") return false;
      } else if (sourceFilter !== "all" && t.content_source !== sourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist_name.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.mood ?? "").toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [submissions, statusFilter, genreFilter, sourceFilter, searchQuery]);

  const rankedTracks = useMemo(
    () =>
      [...submissions].sort(
        (a, b) => b.download_count - a.download_count || b.play_count - a.play_count
      ),
    [submissions]
  );

  const chartData = useMemo(
    () =>
      rankedTracks.slice(0, 8).map((track) => ({
        name: track.title.length > 16 ? `${track.title.slice(0, 15)}…` : track.title,
        fullTitle: track.title,
        play_count: Number(track.play_count),
        download_count: Number(track.download_count),
      })),
    [rankedTracks]
  );

  if (!studioOpen) return null;

  const hasActivity = rankedTracks.some((t) => t.play_count > 0 || t.download_count > 0);
  const avgPlays = counts.total > 0 ? Math.round(counts.totalPlays / counts.total) : 0;
  const avgDownloads = counts.total > 0 ? Math.round(counts.totalDownloads / counts.total) : 0;
  const publishedShare =
    counts.total > 0 ? Math.round((counts.published / counts.total) * 100) : 0;

  const resolvedAvatarUrl =
    avatarPreviewUrl ?? artistAvatarPublicUrl(profile?.avatar_path ?? null) ?? authAvatarUrl;
  const resolvedDisplayName =
    profile?.display_name ||
    displayName.trim() ||
    authDisplayName ||
    userEmail?.split("@")[0] ||
    "Musician";
  const defaultArtistName =
    profile?.display_name || displayName.trim() || userEmail || "Independent Artist";

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      statusFilter !== "all" ||
      genreFilter !== "all" ||
      sourceFilter !== "all"
  );

  function clearFilters() {
    setSearchQuery("");
    setStatusFilter("all");
    setGenreFilter("all");
    setSourceFilter("all");
  }

  function openTracksView(status: TrackStatusFilter) {
    setStatusFilter(status);
    setView("tracks");
    setEditingTrack(null);
    setMobileMenuOpen(false);
    setNotice("");
  }

  function openUploadView(mode: "single" | "bulk" = "single") {
    setUploadMode(mode);
    setEditingTrack(null);
    setView("upload");
    setMobileMenuOpen(false);
    setNotice("");
  }

  function openEditView(track: MusicianSubmissionRow) {
    setEditingTrack(track);
    setView("edit");
    setMobileMenuOpen(false);
    setNotice("");
  }

  function goToView(next: StudioView) {
    setView(next);
    if (next !== "edit") setEditingTrack(null);
    setMobileMenuOpen(false);
    setNotice("");
  }

  async function onAuthSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setAuthBusy(true);
    setError("");
    setNotice("");
    setUnconfirmedEmail(null);

    try {
      if (authMode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        if (data.session?.user) {
          setUserId(data.session.user.id);
          setUserEmail(data.session.user.email ?? email);
          await loadAccountData(data.session.user.id);
          await refreshProfile();
          setView("overview");
          setNotice("Account created! Set up your Artist Profile or upload your first track.");
        } else {
          setUnconfirmedEmail(email);
          setNotice(
            "Check your email inbox (and spam folder) to confirm your account, then sign in."
          );
          setAuthMode("signin");
        }
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) {
          if (/email not confirmed/i.test(err.message)) {
            setUnconfirmedEmail(email);
          }
          throw err;
        }
        if (data.user) {
          setUserId(data.user.id);
          setUserEmail(data.user.email ?? email);
          await loadAccountData(data.user.id);
          await refreshProfile();
          setView("overview");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function onResendConfirmation() {
    if (!unconfirmedEmail || authBusy) return;
    setAuthBusy(true);
    setError("");
    try {
      const { error: err } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
      });
      if (err) throw err;
      setNotice(
        `Confirmation link re-sent to ${unconfirmedEmail}. Check Inbox and Spam/Promotions.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not resend confirmation email. Try again in a moment."
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    if (signOutBusy) return;
    setSignOutBusy(true);
    setError("");
    try {
      await signOut();
      setUserId(null);
      setUserEmail(null);
      setProfile(null);
      setSubmissions([]);
      setDisplayName("");
      setBio("");
      setWebsiteUrl("");
      setYoutubeLink("");
      setSpotifyLink("");
      setEditingTrack(null);
      setDeleteTarget(null);
      setView("overview");
      setMobileMenuOpen(false);
      setNotice("");
    } catch {
      setError("Sign-out failed. Please try again.");
    } finally {
      setSignOutBusy(false);
    }
  }

  function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) {
      setSelectedAvatar(null);
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
        setAvatarPreviewUrl(null);
      }
      return;
    }
    try {
      validateUpload(file, "avatar");
      setProfileError("");
      setSelectedAvatar({ name: file.name, size: file.size });
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      setAvatarPreviewUrl(URL.createObjectURL(file));
    } catch (err) {
      e.currentTarget.value = "";
      setSelectedAvatar(null);
      setProfileError(errorText(err));
    }
  }

  async function onSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!userId || profileBusy) return;
    setProfileBusy(true);
    setProfileError("");
    setProfileNotice("");
    const form = new FormData(e.currentTarget);

    try {
      let avatarPath = profile?.avatar_path ?? null;
      const avatarFile = form.get("avatar");
      if (avatarFile instanceof File && avatarFile.size > 0) {
        const mime = validateUpload(avatarFile, "avatar");
        const path = `${userId}/${crypto.randomUUID()}.${fileExtension(mime)}`;
        const { error: uploadErr } = await supabase.storage
          .from("artist-avatars")
          .upload(path, avatarFile, { contentType: mime, upsert: false });
        if (uploadErr) {
          throw new Error("Avatar upload failed. Check storage migration policies.");
        }
        avatarPath = path;
      }

      const socials: Record<string, string> = {};
      if (youtubeLink.trim()) socials["youtube"] = youtubeLink.trim();
      if (spotifyLink.trim()) socials["spotify"] = spotifyLink.trim();

      const saved = await upsertOwnArtistProfile(userId, {
        display_name: displayName,
        bio,
        website_url: websiteUrl || null,
        avatar_path: avatarPath,
        social_links: socials,
      });
      setProfile(saved);
      setSelectedAvatar(null);
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
        setAvatarPreviewUrl(null);
      }
      await refreshProfile();
      setProfileNotice("Your artist profile has been saved.");
    } catch (err) {
      setProfileError(errorText(err));
    } finally {
      setProfileBusy(false);
    }
  }

  async function onChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const currentPassword = String(form.get("current_password") ?? "");
    const password = String(form.get("new_password") ?? "");
    const confirmPassword = String(form.get("confirm_password") ?? "");
    setPasswordNotice("");
    setPasswordError("");

    if (password !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setPasswordBusy(true);
    const { error: err } = await supabase.auth.updateUser({
      password,
      current_password: currentPassword,
    });
    setPasswordBusy(false);

    if (err) {
      setPasswordError(
        "Password could not be changed. Check your current password and try again."
      );
    } else {
      setPasswordNotice("Your password has been changed.");
      element.reset();
    }
  }

  async function confirmDelete() {
    if (!userId || !deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await deleteOwnSubmission(deleteTarget);
      setDeleteTarget(null);
      await loadAccountData(userId, true);
      setNotice("Track and its stored submission files were deleted.");
    } catch (err) {
      setDeleteError(errorText(err));
    } finally {
      setDeleteBusy(false);
    }
  }

  const navItems = [
    {
      key: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      active: view === "overview",
      badge: undefined as number | undefined,
      onClick: () => goToView("overview"),
    },
    {
      key: "all",
      label: "All My Music",
      icon: Library,
      active: (view === "tracks" && statusFilter === "all") || view === "edit",
      badge: counts.total,
      onClick: () => openTracksView("all"),
    },
    {
      key: "upload",
      label: "Upload Music",
      icon: Upload,
      active: view === "upload",
      badge: undefined as number | undefined,
      onClick: () => openUploadView("single"),
    },
    {
      key: "drafts",
      label: "Draft Music",
      icon: FileAudio,
      active: view === "tracks" && statusFilter === "draft",
      badge: counts.draft,
      onClick: () => openTracksView("draft"),
    },
    {
      key: "submitted",
      label: "Pending Review",
      icon: Send,
      active: view === "tracks" && statusFilter === "submitted",
      badge: counts.submitted,
      onClick: () => openTracksView("submitted"),
    },
    {
      key: "published",
      label: "Published Music",
      icon: Radio,
      active: view === "tracks" && statusFilter === "published",
      badge: counts.published,
      onClick: () => openTracksView("published"),
    },
    {
      key: "rejected",
      label: "Needs Changes",
      icon: AlertCircle,
      active: view === "tracks" && statusFilter === "rejected",
      badge: counts.rejected,
      onClick: () => openTracksView("rejected"),
    },
    {
      key: "analytics",
      label: "Analytics",
      icon: BarChart3,
      active: view === "analytics",
      badge: undefined as number | undefined,
      onClick: () => goToView("analytics"),
    },
    {
      key: "settings",
      label: "Settings",
      icon: Settings,
      active: view === "settings",
      badge: undefined as number | undefined,
      onClick: () => goToView("settings"),
    },
  ];

  function renderNavList(compact: boolean) {
    return (
      <nav aria-label="Musician Studio" className="grid gap-1 px-2">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            aria-label={item.label}
            aria-current={item.active ? "page" : undefined}
            title={compact ? item.label : undefined}
            className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
              item.active
                ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_25%,transparent)]"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            } ${compact ? "justify-center px-0" : ""}`}
          >
            <item.icon
              className={`size-4 shrink-0 ${
                item.key === "rejected" && (item.badge ?? 0) > 0 && !item.active
                  ? "text-destructive"
                  : ""
              }`}
              aria-hidden="true"
            />
            {!compact && (
              <>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                      item.key === "rejected"
                        ? "bg-destructive/15 text-destructive"
                        : item.active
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
        ))}
      </nav>
    );
  }

  function renderAvatar(sizeClass: string, iconClass: string) {
    return resolvedAvatarUrl ? (
      <img
        src={resolvedAvatarUrl}
        alt={resolvedDisplayName}
        className={`${sizeClass} shrink-0 rounded-full border border-border object-cover`}
      />
    ) : (
      <div
        className={`${sizeClass} grid shrink-0 place-items-center rounded-full border border-border bg-secondary text-primary`}
      >
        <UserRound className={iconClass} aria-hidden="true" />
      </div>
    );
  }

  const tracksTitle =
    statusFilter === "draft"
      ? "Draft music"
      : statusFilter === "submitted"
        ? "Pending review"
        : statusFilter === "published"
          ? "Published music"
          : statusFilter === "rejected"
            ? "Needs changes"
            : "All my music";

  const tracksIntro =
    statusFilter === "draft"
      ? "Private drafts only you can see. Complete license details and rights confirmation to submit."
      : statusFilter === "submitted"
        ? "Submissions waiting for administrator review. They remain private until approved."
        : statusFilter === "published"
          ? "Approved tracks live on WaveLibrary. Contact an administrator if changes are needed."
          : statusFilter === "rejected"
            ? "Read reviewer notes below, edit your track, and resubmit for review."
            : "Search, filter, edit, and manage all of your uploaded tracks.";

  // Signed-out full-viewport authentication screen below global Header
  if (!userId) {
    return (
      <div
        className={`fixed inset-x-0 bottom-0 top-16 z-[46] overflow-y-auto bg-background ${
          mode === "bar" ? "pb-28 md:pb-24" : "pb-8"
        }`}
        role="region"
        aria-label="Musician Studio Sign In"
      >
        <div className="mx-auto flex min-h-full max-w-5xl flex-col px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setStudioOpen(false)}
              className={`${adminOutline} h-9 px-3.5 text-xs`}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to website
            </button>
          </div>

          <div className="my-auto grid items-center gap-10 lg:grid-cols-[1.05fr_430px] lg:gap-14">
            <div className="hidden lg:block">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Creator workspace
              </span>
              <h1 className="mt-5 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground">
                Upload & manage your{" "}
                <span className="text-brand">WaveLibrary</span> music.
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">
                Submit single tracks or bulk batches, track plays and downloads, manage your
                public artist profile, and sync favorites across every device.
              </p>
              <div className="mt-8 grid max-w-lg grid-cols-2 gap-4">
                <div className="rounded-2xl border border-border bg-card/70 p-4">
                  <p className="text-sm font-semibold text-foreground">Private review queue</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    Drafts and pending submissions stay hidden until verified and approved.
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card/70 p-4">
                  <p className="text-sm font-semibold text-foreground">Cross-device sync</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    Save favorites, playlists, and your public artist profile in one place.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-card p-6 shadow-card sm:p-8">
              <div className="mb-6 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <LogoMark className="size-9" />
                  <div>
                    <p className="font-display text-sm font-semibold text-foreground">
                      WaveLibrary <span className="text-primary">Studio</span>
                    </p>
                    <p className="text-xs text-muted-foreground">Musician portal</p>
                  </div>
                </div>
              </div>

              <div className="mb-5 flex gap-1 rounded-full border border-border bg-background p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                    setError("");
                  }}
                  className={`flex-1 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                    authMode === "signin"
                      ? "bg-primary/20 text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setError("");
                  }}
                  className={`flex-1 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
                    authMode === "signup"
                      ? "bg-primary/20 text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Create account
                </button>
              </div>

              <h2 className="font-display text-2xl font-semibold text-foreground">
                {authMode === "signin" ? "Sign in to Studio" : "Create musician account"}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {authMode === "signin"
                  ? "Access your tracks, analytics, and artist profile."
                  : "Start submitting music and syncing your library."}
              </p>

              {error && (
                <AlertBanner tone="error" className="mt-5">
                  {error}
                </AlertBanner>
              )}
              {notice && (
                <AlertBanner tone="success" className="mt-5">
                  {notice}
                </AlertBanner>
              )}

              <form onSubmit={(e) => void onAuthSubmit(e)} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="musician-email" className="mb-2 block text-xs font-medium">
                    Email address
                  </label>
                  <input
                    id="musician-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    className={adminInput}
                  />
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label htmlFor="musician-password" className="text-xs font-medium">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {showAuthPassword ? (
                        <>
                          <EyeOff className="size-3.5" aria-hidden="true" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="size-3.5" aria-hidden="true" />
                          Show
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    id="musician-password"
                    name="password"
                    type={showAuthPassword ? "text" : "password"}
                    autoComplete={authMode === "signup" ? "new-password" : "current-password"}
                    minLength={authMode === "signup" ? 8 : undefined}
                    required
                    className={adminInput}
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className={`${adminButton} mt-2 h-11 w-full`}
                >
                  {authBusy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  {authBusy
                    ? "Please wait…"
                    : authMode === "signup"
                      ? "Create musician account"
                      : "Sign in to Studio"}
                </button>
                {unconfirmedEmail && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onResendConfirmation()}
                    className={`${adminOutline} w-full text-xs text-primary`}
                  >
                    Resend confirmation email to {unconfirmedEmail}
                  </button>
                )}
              </form>

              <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
                Musician accounts can manage a public artist profile, sync favorites and
                playlists, and submit tracks for admin approval. Only administrators can publish
                tracks publicly.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Signed-in workspace below global Header matching AdminLayout.tsx
  return (
    <div
      className={`fixed inset-x-0 bottom-0 top-16 z-[46] overflow-y-auto bg-background ${
        mode === "bar" ? "pb-28 md:pb-24" : "pb-10"
      }`}
      role="region"
      aria-label="Musician Studio"
    >
      <div className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close studio menu" : "Open studio menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="musician-mobile-drawer"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`${adminOutline} h-8 px-3 text-xs md:hidden`}
            >
              {mobileMenuOpen ? (
                <X className="size-3.5" aria-hidden="true" />
              ) : (
                <Menu className="size-3.5" aria-hidden="true" />
              )}
              Menu
            </button>

            <button
              type="button"
              aria-label={sidebarCollapsed ? "Expand studio sidebar" : "Collapse studio sidebar"}
              aria-expanded={!sidebarCollapsed}
              aria-controls="musician-sidebar"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className={`${adminOutline} hidden h-8 px-3 text-xs md:inline-flex`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="size-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-3.5" aria-hidden="true" />
              )}
              <span>{sidebarCollapsed ? "Expand menu" : "Musician workspace"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium sm:inline-flex ${
                cloudSynced
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                  : "border-primary/25 bg-primary/10 text-primary"
              }`}
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {cloudSynced ? "Favorites synced" : "Musician account"}
            </span>
            <button
              type="button"
              onClick={() => setStudioOpen(false)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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
          <div
            id="musician-mobile-drawer"
            className="mb-5 rounded-2xl border border-border bg-card py-4 shadow-card md:hidden"
          >
            <div className="mb-3 flex items-center gap-3 border-b border-border px-4 pb-3">
              {renderAvatar("size-9", "size-4")}
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-foreground">
                  {resolvedDisplayName}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{userEmail}</p>
              </div>
            </div>
            {renderNavList(false)}
            <div className="mt-3 border-t border-border px-2 pt-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signOutBusy}
                className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                <span>{signOutBusy ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          </div>
        )}

        <div
          className={`grid items-start gap-6 lg:gap-8 ${
            sidebarCollapsed
              ? "grid-cols-1 md:grid-cols-[68px_minmax(0,1fr)]"
              : "grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)]"
          }`}
        >
          <aside
            id="musician-sidebar"
            className="sticky top-16 hidden rounded-2xl border border-border bg-card py-4 shadow-card/50 md:block"
          >
            <div
              className={`mb-3 flex items-center gap-3 border-b border-border px-4 pb-4 ${
                sidebarCollapsed ? "justify-center px-2" : ""
              }`}
            >
              {renderAvatar("size-9", "size-4")}
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-foreground">
                    {resolvedDisplayName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">Musician Studio</p>
                </div>
              )}
            </div>

            {renderNavList(sidebarCollapsed)}

            <div className="mt-4 border-t border-border px-2 pt-4">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signOutBusy}
                aria-label="Sign out"
                title={sidebarCollapsed ? "Sign out" : undefined}
                className={`flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50 ${
                  sidebarCollapsed ? "justify-center px-0" : ""
                }`}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span>{signOutBusy ? "Signing out…" : "Sign out"}</span>}
              </button>
              {!sidebarCollapsed && userEmail && (
                <p
                  className="mt-3 truncate px-3 text-[11px] text-muted-foreground"
                  title={userEmail}
                >
                  {userEmail}
                </p>
              )}
            </div>
          </aside>

          <section className="min-w-0">
            {migrationMissing && (
              <AlertBanner tone="warning" className="mb-5">
                Apply migration{" "}
                <code className="font-mono">
                  20261222140000_musician_accounts_submissions_library.sql
                </code>{" "}
                in Supabase SQL Editor / CLI to activate artist profiles, submissions, and cloud
                sync.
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
              <StudioSkeleton />
            ) : view === "overview" ? (
              <>
                <AdminHeading
                  eyebrow="Overview"
                  title="Your studio overview"
                  intro="Live stats, review statuses, and recent submissions from your Supabase musician account."
                >
                  <button
                    type="button"
                    onClick={() => openUploadView("single")}
                    className={adminButton}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    Upload music
                  </button>
                </AdminHeading>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  {[
                    {
                      label: "Total tracks",
                      value: counts.total,
                      icon: Library,
                      accent: "text-primary bg-primary/10",
                      onClick: () => openTracksView("all"),
                    },
                    {
                      label: "Published live",
                      value: counts.published,
                      icon: Radio,
                      accent: "text-emerald-300 bg-emerald-500/10",
                      onClick: () => openTracksView("published"),
                    },
                    {
                      label: "Pending review",
                      value: counts.submitted,
                      icon: Send,
                      accent: "text-sky-300 bg-sky-500/10",
                      onClick: () => openTracksView("submitted"),
                    },
                    {
                      label: "Total plays",
                      value: counts.totalPlays,
                      icon: Headphones,
                      accent: "text-sky-300 bg-sky-500/10",
                      onClick: () => goToView("analytics"),
                    },
                    {
                      label: "Total downloads",
                      value: counts.totalDownloads,
                      icon: Download,
                      accent: "text-violet-300 bg-violet-500/10",
                      onClick: () => goToView("analytics"),
                    },
                  ].map((stat) => (
                    <button
                      key={stat.label}
                      type="button"
                      onClick={stat.onClick}
                      className={`${adminCard} group flex flex-col justify-between text-left transition-colors hover:border-primary/40`}
                    >
                      <div className="mb-5 flex w-full items-center justify-between">
                        <span className={`grid size-10 place-items-center rounded-xl ${stat.accent}`}>
                          <stat.icon className="size-5" aria-hidden="true" />
                        </span>
                        <ArrowUpRight
                          className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                        <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-foreground">
                          {stat.value.toLocaleString("en-US")}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="my-7 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-sm font-semibold text-foreground">
                          Publishing progress
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {counts.published.toLocaleString("en-US")} of{" "}
                          {counts.total.toLocaleString("en-US")} tracks are currently public
                          {counts.draft > 0 ? ` · ${counts.draft} drafts` : ""}
                          {counts.rejected > 0 ? ` · ${counts.rejected} need changes` : ""}.
                        </p>
                      </div>
                      <span className="font-display text-2xl font-semibold tabular-nums text-primary">
                        {publishedShare}%
                      </span>
                    </div>
                    <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${publishedShare}%` }}
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                        AI-generated: {counts.aiTracks.toLocaleString("en-US")}
                      </span>
                      <span>Original: {counts.originalTracks.toLocaleString("en-US")}</span>
                      <span>Licensed: {counts.licensedTracks.toLocaleString("en-US")}</span>
                    </div>
                  </div>

                  <div className={`${adminCard} flex flex-col justify-between gap-4`}>
                    <div>
                      <p className="font-display text-sm font-semibold text-foreground">
                        Quick actions
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Jump directly to common studio tasks.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openUploadView("bulk")}
                        className={adminOutline}
                      >
                        <Layers className="size-4" aria-hidden="true" />
                        Bulk upload
                      </button>
                      <button
                        type="button"
                        onClick={() => openTracksView("draft")}
                        className={adminOutline}
                      >
                        <FileAudio className="size-4" aria-hidden="true" />
                        Drafts
                      </button>
                      <button
                        type="button"
                        onClick={() => goToView("settings")}
                        className={adminOutline}
                      >
                        <UserRound className="size-4" aria-hidden="true" />
                        Artist profile
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-foreground">
                      Recently uploaded tracks
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Your latest 6 drafts and submissions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTracksView("all")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View all my music
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                {submissions.length > 0 ? (
                  <StudioTrackTable
                    tracks={submissions.slice(0, 6)}
                    onEdit={openEditView}
                    onDelete={(track) => {
                      setDeleteError("");
                      setDeleteTarget(track);
                    }}
                    onOpenPublic={() => setStudioOpen(false)}
                  />
                ) : (
                  <EmptyState
                    title="Your studio starts here"
                    description="Upload your first single track or drag in multiple audio files to begin."
                    action={
                      <button
                        type="button"
                        onClick={() => openUploadView("single")}
                        className={adminButton}
                      >
                        <Upload className="size-4" aria-hidden="true" />
                        Upload your first track
                      </button>
                    }
                  />
                )}
              </>
            ) : view === "tracks" ? (
              <>
                <AdminHeading eyebrow="Music Management" title={tracksTitle} intro={tracksIntro}>
                  <button
                    type="button"
                    onClick={() => openUploadView("single")}
                    className={adminButton}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    Upload music
                  </button>
                </AdminHeading>

                <div className="mb-5 grid gap-3 xl:grid-cols-[minmax(200px,1fr)_170px_170px_170px]">
                  <div className="relative">
                    <label htmlFor="musician-track-search" className="sr-only">
                      Search your music
                    </label>
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      id="musician-track-search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search titles, genres, moods, tags…"
                      className={`${adminInput} pl-10 ${searchQuery ? "pr-10" : ""}`}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Clear search text"
                        onClick={() => setSearchQuery("")}
                        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <Select
                    value={statusFilter}
                    onValueChange={(v) => setStatusFilter(v as TrackStatusFilter)}
                  >
                    <SelectTrigger aria-label="Filter status" className="h-11 rounded-xl bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All statuses</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="submitted">Pending review</SelectItem>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="rejected">Needs changes</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={genreFilter} onValueChange={setGenreFilter}>
                    <SelectTrigger aria-label="Filter genre" className="h-11 rounded-xl bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All genres</SelectItem>
                      {genres.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={sourceFilter}
                    onValueChange={(v) => setSourceFilter(v as SourceFilter)}
                  >
                    <SelectTrigger aria-label="Filter music type" className="h-11 rounded-xl bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All music types</SelectItem>
                      <SelectItem value="ai_generated">AI-generated</SelectItem>
                      <SelectItem value="original">Original music</SelectItem>
                      <SelectItem value="licensed">Licensed music</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <p>
                    {filteredSubmissions.length.toLocaleString("en-US")}{" "}
                    {filteredSubmissions.length === 1 ? "track" : "tracks"}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="font-medium text-primary hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                {filteredSubmissions.length > 0 ? (
                  <StudioTrackTable
                    tracks={filteredSubmissions}
                    onEdit={openEditView}
                    onDelete={(track) => {
                      setDeleteError("");
                      setDeleteTarget(track);
                    }}
                    onOpenPublic={() => setStudioOpen(false)}
                  />
                ) : (
                  <EmptyState
                    title={hasActiveFilters ? "No matching tracks" : "No tracks yet"}
                    description={
                      hasActiveFilters
                        ? "Try adjusting or clearing your search and filters."
                        : "Upload your first track as a private draft or submit it for admin approval."
                    }
                    action={
                      hasActiveFilters ? (
                        <button type="button" onClick={clearFilters} className={adminOutline}>
                          Clear filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openUploadView("single")}
                          className={adminButton}
                        >
                          <Upload className="size-4" aria-hidden="true" />
                          Upload music
                        </button>
                      )
                    }
                  />
                )}
              </>
            ) : view === "upload" ? (
              <div>
                <div
                  role="tablist"
                  aria-label="Upload mode"
                  className="mb-6 inline-flex rounded-full border border-border bg-card p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={uploadMode === "single"}
                    onClick={() => setUploadMode("single")}
                    className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                      uploadMode === "single"
                        ? "bg-primary/20 text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Upload className="size-3.5" aria-hidden="true" />
                    Single track
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={uploadMode === "bulk"}
                    onClick={() => setUploadMode("bulk")}
                    className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-medium transition-colors ${
                      uploadMode === "bulk"
                        ? "bg-primary/20 text-primary"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="size-3.5" aria-hidden="true" />
                    Multiple tracks (bulk)
                  </button>
                </div>

                {uploadMode === "single" ? (
                  <MusicianTrackEditor
                    key="new-track"
                    userId={userId}
                    defaultArtistName={defaultArtistName}
                    onBack={() => openTracksView("all")}
                    onSaved={async (message) => {
                      await loadAccountData(userId, true);
                      setStatusFilter("all");
                      setView("tracks");
                      setNotice(message);
                    }}
                  />
                ) : (
                  <MusicianBulkUploader
                    userId={userId}
                    defaultArtistName={defaultArtistName}
                    onBack={() => openTracksView("all")}
                    onDone={async () => {
                      await loadAccountData(userId, true);
                    }}
                  />
                )}
              </div>
            ) : view === "edit" && editingTrack ? (
              <MusicianTrackEditor
                key={editingTrack.id}
                userId={userId}
                defaultArtistName={defaultArtistName}
                track={editingTrack}
                onBack={() => openTracksView("all")}
                onSaved={async (message) => {
                  await loadAccountData(userId, true);
                  setEditingTrack(null);
                  setStatusFilter("all");
                  setView("tracks");
                  setNotice(message);
                }}
              />
            ) : view === "analytics" ? (
              <>
                <AdminHeading
                  eyebrow="Analytics"
                  title="Your music analytics"
                  intro="Lifetime listening and download activity across your uploaded WaveLibrary tracks."
                >
                  <button
                    type="button"
                    onClick={() => openUploadView("single")}
                    className={adminButton}
                  >
                    <Upload className="size-4" aria-hidden="true" />
                    Upload music
                  </button>
                </AdminHeading>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className={adminCard}>
                    <div className="mb-4 grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-300">
                      <Headphones className="size-5" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">Total plays</p>
                    <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
                      {counts.totalPlays.toLocaleString("en-US")}
                    </p>
                  </div>

                  <div className={adminCard}>
                    <div className="mb-4 grid size-10 place-items-center rounded-xl bg-violet-500/10 text-violet-300">
                      <Download className="size-5" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">Total downloads</p>
                    <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
                      {counts.totalDownloads.toLocaleString("en-US")}
                    </p>
                  </div>

                  <div className={adminCard}>
                    <div className="mb-4 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                      <TrendingUp className="size-5" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">Avg plays / track</p>
                    <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
                      {avgPlays.toLocaleString("en-US")}
                    </p>
                  </div>

                  <div className={adminCard}>
                    <div className="mb-4 grid size-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
                      <BarChart3 className="size-5" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Avg downloads / track
                    </p>
                    <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums">
                      {avgDownloads.toLocaleString("en-US")}
                    </p>
                  </div>
                </div>

                {chartData.length > 0 && hasActivity && (
                  <div className={`${adminCard} mt-6`}>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-foreground">
                          Plays vs downloads by top tracks
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Showing up to 8 highest-performing tracks from your account.
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-2.5 rounded-sm bg-[var(--chart-1)]"
                            aria-hidden="true"
                          />
                          Plays
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="size-2.5 rounded-sm bg-[var(--chart-2)]"
                            aria-hidden="true"
                          />
                          Downloads
                        </span>
                      </div>
                    </div>

                    <ChartContainer config={chartConfig} className="h-[280px] w-full">
                      <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" strokeOpacity={0.25} />
                        <XAxis
                          dataKey="name"
                          tickLine={false}
                          axisLine={false}
                          tickMargin={10}
                          fontSize={11}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                          fontSize={11}
                        />
                        <ChartTooltip
                          content={
                            <ChartTooltipContent
                              labelFormatter={(_, payload) => {
                                const first = payload?.[0]?.payload as
                                  | { fullTitle?: unknown }
                                  | undefined;
                                return typeof first?.fullTitle === "string"
                                  ? first.fullTitle
                                  : "";
                              }}
                            />
                          }
                        />
                        <Bar
                          dataKey="play_count"
                          fill="var(--color-play_count)"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="download_count"
                          fill="var(--color-download_count)"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ChartContainer>
                  </div>
                )}

                <div className="mb-4 mt-8">
                  <h2 className="font-display text-lg font-semibold text-foreground">
                    Track performance
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Ranked strictly by real Supabase download and play totals.
                  </p>
                </div>

                {rankedTracks.length > 0 ? (
                  <div className="overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="divide-y divide-border">
                      {rankedTracks.map((track, index) => (
                        <div
                          key={track.id}
                          className="flex flex-wrap items-center gap-4 px-4 py-3.5 transition-colors hover:bg-secondary/35 sm:px-5"
                        >
                          <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                            {index + 1}
                          </span>
                          <Cover url={track.coverUrl ?? null} title={track.title} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {track.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {track.artist_name} · {track.genre}
                            </p>
                          </div>
                          <StatusBadge status={track.status} />
                          <div className="min-w-[110px] text-right text-xs tabular-nums">
                            <p className="font-medium text-foreground">
                              {track.download_count.toLocaleString("en-US")} downloads
                            </p>
                            <p className="mt-0.5 text-muted-foreground">
                              {track.play_count.toLocaleString("en-US")} plays
                            </p>
                          </div>
                          {canEditStatus(track.status) && (
                            <button
                              type="button"
                              onClick={() => openEditView(track)}
                              aria-label={`Edit ${track.title}`}
                              className="grid size-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="No activity yet"
                    description="Upload and submit a track to begin tracking plays and downloads once approved."
                    action={
                      <button
                        type="button"
                        onClick={() => openUploadView("single")}
                        className={adminButton}
                      >
                        <Upload className="size-4" aria-hidden="true" />
                        Upload music
                      </button>
                    }
                  />
                )}

                <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                  Counts represent preview and download links issued successfully. They do not
                  measure unique listeners or completed downloads. No payment or revenue sharing
                  system is active in the current release.
                </p>
              </>
            ) : (
              <>
                <AdminHeading
                  eyebrow="Settings"
                  title="Artist profile & settings"
                  intro="Update your public artist identity, avatar, social links, and account password."
                />

                <div className="grid gap-6 xl:grid-cols-2">
                  <form className={adminCard} onSubmit={(e) => void onSaveProfile(e)}>
                    <h2 className="mb-5 flex items-center gap-2 font-display text-lg font-semibold">
                      <UserRound className="size-5 text-primary" aria-hidden="true" />
                      Artist profile
                    </h2>

                    <div className="mb-6 flex items-center gap-4 rounded-xl border border-border bg-background/60 p-4">
                      {renderAvatar("size-16", "size-6")}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {resolvedDisplayName}
                        </p>
                        <p className="mt-0.5 break-all text-xs text-muted-foreground">
                          {userEmail}
                        </p>
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                          <ShieldCheck className="size-3" aria-hidden="true" />
                          {profile?.verified
                            ? "Verified artist"
                            : "Public once verified or a track is approved"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="mus-display-name"
                          className="mb-2 block text-xs font-medium"
                        >
                          Artist / display name <span className="text-primary">*</span>
                        </label>
                        <input
                          id="mus-display-name"
                          required
                          maxLength={120}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your stage or artist name"
                          className={adminInput}
                        />
                      </div>

                      <div>
                        <label htmlFor="mus-bio" className="mb-2 block text-xs font-medium">
                          Bio
                        </label>
                        <textarea
                          id="mus-bio"
                          rows={3}
                          maxLength={2000}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Tell listeners about your music style…"
                          className={`${adminInput} h-auto py-3`}
                        />
                      </div>

                      <div>
                        <label htmlFor="mus-avatar" className="mb-2 block text-xs font-medium">
                          Profile picture (avatar)
                        </label>
                        <input
                          id="mus-avatar"
                          name="avatar"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleAvatarChange}
                          className="block w-full text-xs text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-secondary/80"
                        />
                        {selectedAvatar ? (
                          <p className="mt-2 text-xs text-primary">
                            Selected: {selectedAvatar.name} ({formatFileSize(selectedAvatar.size)})
                          </p>
                        ) : (
                          <p className="mt-2 text-xs text-muted-foreground">
                            JPG, PNG, or WebP up to 5 MB.
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="mus-website" className="mb-2 block text-xs font-medium">
                          Website URL
                        </label>
                        <input
                          id="mus-website"
                          type="url"
                          value={websiteUrl}
                          onChange={(e) => setWebsiteUrl(e.target.value)}
                          placeholder="https://yoursite.com"
                          className={adminInput}
                        />
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="mus-youtube" className="mb-2 block text-xs font-medium">
                            YouTube link
                          </label>
                          <input
                            id="mus-youtube"
                            type="url"
                            value={youtubeLink}
                            onChange={(e) => setYoutubeLink(e.target.value)}
                            placeholder="https://youtube.com/@…"
                            className={adminInput}
                          />
                        </div>
                        <div>
                          <label htmlFor="mus-spotify" className="mb-2 block text-xs font-medium">
                            Spotify link
                          </label>
                          <input
                            id="mus-spotify"
                            type="url"
                            value={spotifyLink}
                            onChange={(e) => setSpotifyLink(e.target.value)}
                            placeholder="https://open.spotify.com/…"
                            className={adminInput}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={profileBusy}
                      className={`${adminButton} mt-6`}
                      type="submit"
                    >
                      {profileBusy ? "Saving…" : "Save profile"}
                    </button>

                    {profileNotice && (
                      <AlertBanner tone="success" className="mt-4">
                        {profileNotice}
                      </AlertBanner>
                    )}
                    {profileError && (
                      <AlertBanner tone="error" className="mt-4">
                        {profileError}
                      </AlertBanner>
                    )}
                  </form>

                  <form className={adminCard} onSubmit={(e) => void onChangePassword(e)}>
                    <div className="mb-5 flex items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                        <KeyRound className="size-5 text-primary" aria-hidden="true" />
                        Change password
                      </h2>
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide passwords" : "Show passwords"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? (
                          <>
                            <EyeOff className="size-3.5" aria-hidden="true" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5" aria-hidden="true" />
                            Show
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-4">
                      {[
                        {
                          id: "mus_current_password",
                          name: "current_password",
                          label: "Current password",
                          auto: "current-password",
                        },
                        {
                          id: "mus_new_password",
                          name: "new_password",
                          label: "New password",
                          auto: "new-password",
                        },
                        {
                          id: "mus_confirm_password",
                          name: "confirm_password",
                          label: "Confirm new password",
                          auto: "new-password",
                        },
                      ].map((field) => (
                        <div key={field.id}>
                          <label htmlFor={field.id} className="mb-2 block text-xs font-medium">
                            {field.label}
                          </label>
                          <input
                            id={field.id}
                            name={field.name}
                            autoComplete={field.auto}
                            type={showPassword ? "text" : "password"}
                            minLength={field.name === "current_password" ? undefined : 12}
                            required
                            className={adminInput}
                          />
                        </div>
                      ))}
                    </div>

                    <p className="mt-3 text-xs text-muted-foreground">
                      Use at least 12 characters for your new password.
                    </p>

                    <button
                      disabled={passwordBusy}
                      className={`${adminButton} mt-6`}
                      type="submit"
                    >
                      {passwordBusy ? "Updating…" : "Change password"}
                    </button>

                    {passwordNotice && (
                      <AlertBanner tone="success" className="mt-4">
                        {passwordNotice}
                      </AlertBanner>
                    )}
                    {passwordError && (
                      <AlertBanner tone="error" className="mt-4">
                        {passwordError}
                      </AlertBanner>
                    )}
                  </form>
                </div>

                <div className={`${adminCard} mt-6`}>
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold">
                    <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                    Submission privacy & permissions
                  </h2>
                  <p className="mt-2.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
                    Your drafts, submitted tracks, and audio files stay isolated inside your own
                    private folder and are protected by Supabase Row Level Security. Only
                    administrators can approve and publish tracks to the public WaveLibrary
                    catalog. You can edit tracks while they are Draft, Pending Review, or Needs
                    Changes, and delete Draft or Rejected tracks anytime.
                  </p>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes your track and its stored submission files (cover image,
              preview audio, and original audio). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteTarget && (
            <div className="flex items-center gap-3 rounded-xl border border-border bg-background/70 p-3">
              <Cover
                url={deleteTarget.coverUrl ?? null}
                title={deleteTarget.title}
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {deleteTarget.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {deleteTarget.artist_name} · {deleteTarget.genre} · {deleteTarget.status}
                </p>
              </div>
            </div>
          )}

          {deleteError && <AlertBanner tone="error">{deleteError}</AlertBanner>}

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
              <Trash2 className="size-4" aria-hidden="true" />
              {deleteBusy ? "Deleting…" : "Delete permanently"}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
