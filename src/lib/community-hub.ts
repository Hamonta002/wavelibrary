import { supabase } from "@/integrations/supabase/client";
import { artistAvatarPublicUrl, type ArtistProfile } from "./community";

/**
 * Typed client helpers for tables/RPCs added by migration
 * `20261222150000_community_hub.sql`.
 * Until `supabase gen types typescript` is re-run, queries go through this narrow wrapper.
 */
interface RawDbApi {
  from: (table: string) => unknown;
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{
    data: unknown;
    error: { code?: string; message?: string } | null;
  }>;
}

const rawDb = supabase as unknown as RawDbApi;

export type CommunityCategory = "showcase" | "request" | "tips" | "general";
export type CommunityRequestStatus = "open" | "fulfilled";
export type CommunityReaction = "like" | "love" | "fire" | "clap" | "haha" | "wow";
export type CommunityReportReason =
  | "spam"
  | "harassment"
  | "copyright"
  | "unlicensed"
  | "misleading_ai"
  | "other";
export type CommunityReportStatus = "open" | "resolved" | "dismissed";

export interface CommunityAuthorBadge {
  id: string;
  display_name: string;
  avatar_path: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

export interface CommunityPostRow {
  id: string;
  author_id: string;
  category: CommunityCategory;
  title: string;
  body: string;
  image_path?: string | null;
  track_id: string | null;
  request_status: CommunityRequestStatus | null;
  pinned: boolean;
  likes_count: number;
  comments_count: number;
  created_at: string;
  updated_at: string;
}

export const COMMUNITY_REACTIONS: Array<{
  key: CommunityReaction;
  emoji: string;
  label: string;
}> = [
  { key: "like", emoji: "👍", label: "Like" },
  { key: "love", emoji: "❤️", label: "Love" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "clap", emoji: "👏", label: "Clap" },
  { key: "haha", emoji: "😂", label: "Haha" },
  { key: "wow", emoji: "😮", label: "Wow" },
];

export type ReactionCountsMap = Map<string, Partial<Record<CommunityReaction, number>>>;
export type UserReactionsMap = Map<string, Set<CommunityReaction>>;

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_COMMUNITY_IMAGE_BYTES = 8 * 1024 * 1024;

export function validateCommunityImage(file: File): string {
  const mime = file.type.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES[mime]) {
    throw new Error("Choose a JPG, PNG, WebP, or GIF image.");
  }
  if (file.size === 0) {
    throw new Error("The selected image file is empty.");
  }
  if (file.size > MAX_COMMUNITY_IMAGE_BYTES) {
    throw new Error("Community photos must be 8 MB or smaller.");
  }
  return mime;
}

export function communityImagePublicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const { data } = supabase.storage.from("community-media").getPublicUrl(path);
  return data.publicUrl || null;
}

export async function uploadCommunityImage(
  userId: string,
  postId: string,
  file: File
): Promise<string> {
  const mime = validateCommunityImage(file);
  const ext = ALLOWED_IMAGE_TYPES[mime] ?? "jpg";
  const path = `${userId}/${postId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("community-media")
    .upload(path, file, { contentType: mime, upsert: false });
  if (error) {
    throw new Error(
      /bucket not found|row-level security|policy/i.test(error.message ?? "")
        ? "Photo upload requires migration 20261222153000_community_reactions_media.sql in Supabase."
        : error.message || "Could not upload photo."
    );
  }
  return path;
}

export async function removeCommunityImage(path: string | null | undefined): Promise<void> {
  if (!path || path.includes("..")) return;
  await supabase.storage.from("community-media").remove([path]).catch(() => undefined);
}

export interface CommunityCommentRow {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface CommunityReportRow {
  id: string;
  reporter_id: string;
  post_id: string | null;
  comment_id: string | null;
  reason: CommunityReportReason;
  details: string;
  status: CommunityReportStatus;
  created_at: string;
}

export const COMMUNITY_CATEGORY_LABELS: Record<CommunityCategory, string> = {
  showcase: "Showcase",
  request: "Track Request",
  tips: "Tips & Tools",
  general: "General",
};

export const COMMUNITY_REPORT_LABELS: Record<CommunityReportReason, string> = {
  spam: "Spam or self-promotion",
  harassment: "Harassment or abuse",
  copyright: "Copyright concern",
  unlicensed: "Unlicensed music link",
  misleading_ai: "Missing or misleading AI label",
  other: "Other issue",
};

function isMissingRelationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    /does not exist|schema cache|could not find the function/i.test(error.message ?? "")
  );
}

export async function fetchAuthorBadges(
  authorIds: string[]
): Promise<Map<string, CommunityAuthorBadge>> {
  const unique = Array.from(new Set(authorIds.filter(Boolean)));
  const map = new Map<string, CommunityAuthorBadge>();
  if (unique.length === 0) return map;

  try {
    const { data, error } = await rawDb.rpc("get_community_author_profiles", {
      author_ids: unique,
    });
    if (error || !Array.isArray(data)) return map;
    for (const row of data as Array<{
      id: string;
      display_name: string;
      avatar_path: string | null;
      verified: boolean;
    }>) {
      map.set(row.id, {
        ...row,
        avatarUrl: artistAvatarPublicUrl(row.avatar_path),
      });
    }
  } catch {
    // Graceful fallback if RPC isn't available yet.
  }
  return map;
}

export async function fetchCommunityPosts(
  currentUserId: string | null
): Promise<{
  posts: CommunityPostRow[];
  likedIds: Set<string>;
  authors: Map<string, CommunityAuthorBadge>;
  migrationMissing: boolean;
}> {
  const table = rawDb.from("community_posts") as {
    select: (cols: string) => {
      order: (
        col: string,
        opts: { ascending: boolean }
      ) => {
        order: (
          col2: string,
          opts2: { ascending: boolean }
        ) => {
          limit: (n: number) => Promise<{
            data: CommunityPostRow[] | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  const { data, error } = await table
    .select("*")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    if (isMissingRelationError(error)) {
      return { posts: [], likedIds: new Set(), authors: new Map(), migrationMissing: true };
    }
    throw new Error(error.message || "Could not load community discussions.");
  }

  const posts = data ?? [];
  const likedIds = new Set<string>();
  const authorIds = posts.map((p) => p.author_id);

  const [authors] = await Promise.all([
    fetchAuthorBadges(authorIds),
    (async () => {
      if (!currentUserId || posts.length === 0) return;
      try {
        const likesTable = rawDb.from("community_post_likes") as {
          select: (cols: string) => {
            eq: (col: string, val: string) => Promise<{
              data: Array<{ post_id: string }> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
        const { data: likeRows } = await likesTable
          .select("post_id")
          .eq("user_id", currentUserId);
        for (const r of likeRows ?? []) likedIds.add(r.post_id);
      } catch {
        // Ignore gracefully.
      }
    })(),
  ]);

  return { posts, likedIds, authors, migrationMissing: false };
}

export async function createCommunityPost(input: {
  id?: string;
  author_id: string;
  category: CommunityCategory;
  title: string;
  body: string;
  image_path: string | null;
  track_id: string | null;
}): Promise<CommunityPostRow> {
  const table = rawDb.from("community_posts") as {
    insert: (row: {
      id?: string;
      author_id: string;
      category: CommunityCategory;
      title: string;
      body: string;
      image_path?: string | null;
      track_id: string | null;
      request_status: CommunityRequestStatus | null;
    }) => {
      select: (cols: string) => {
        single: () => Promise<{
          data: CommunityPostRow | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  const row: {
    id?: string;
    author_id: string;
    category: CommunityCategory;
    title: string;
    body: string;
    image_path?: string | null;
    track_id: string | null;
    request_status: CommunityRequestStatus | null;
  } = {
    author_id: input.author_id,
    category: input.category,
    title: input.title.trim(),
    body: input.body.trim(),
    track_id: input.track_id,
    request_status: input.category === "request" ? "open" : null,
  };
  if (input.id) row.id = input.id;
  if (input.image_path) row.image_path = input.image_path;

  const { data, error } = await table.insert(row).select("*").single();

  if (error || !data) {
    throw new Error(error?.message || "Could not publish your post.");
  }
  return data;
}

export async function updateCommunityPost(
  postId: string,
  patch: Partial<
    Pick<
      CommunityPostRow,
      "title" | "body" | "category" | "image_path" | "track_id" | "pinned" | "request_status"
    >
  >
): Promise<CommunityPostRow> {
  const table = rawDb.from("community_posts") as {
    update: (row: typeof patch) => {
      eq: (col: string, val: string) => {
        select: (cols: string) => {
          single: () => Promise<{
            data: CommunityPostRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  const { data, error } = await table.update(patch).eq("id", postId).select("*").single();
  if (error || !data) {
    throw new Error(error?.message || "Could not update post.");
  }
  return data;
}

export async function deleteCommunityPost(
  postId: string,
  imagePath?: string | null
): Promise<void> {
  const table = rawDb.from("community_posts") as {
    delete: () => {
      eq: (col: string, val: string) => Promise<{
        error: { code?: string; message?: string } | null;
      }>;
    };
  };
  const { error } = await table.delete().eq("id", postId);
  if (error) throw new Error(error.message || "Could not delete post.");
  if (imagePath) {
    await removeCommunityImage(imagePath);
  }
}

export async function toggleCommunityPostLike(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<void> {
  const table = rawDb.from("community_post_likes") as {
    insert: (row: { post_id: string; user_id: string }) => Promise<{
      error: { code?: string; message?: string } | null;
    }>;
    delete: () => {
      eq: (c: string, v: string) => {
        eq: (c2: string, v2: string) => Promise<{
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  if (currentlyLiked) {
    const { error } = await table.delete().eq("post_id", postId).eq("user_id", userId);
    if (error) throw new Error(error.message || "Could not remove like.");
  } else {
    const { error } = await table.insert({ post_id: postId, user_id: userId });
    if (error && error.code !== "23505") {
      throw new Error(error.message || "Could not like post.");
    }
  }
}

export async function fetchPostComments(postId: string): Promise<{
  comments: CommunityCommentRow[];
  authors: Map<string, CommunityAuthorBadge>;
}> {
  const table = rawDb.from("community_comments") as {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        order: (col: string, opts: { ascending: boolean }) => Promise<{
          data: CommunityCommentRow[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  const { data, error } = await table
    .select("*")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(error.message || "Could not load comments.");
  }
  const comments = data ?? [];
  const authors = await fetchAuthorBadges(comments.map((c) => c.author_id));
  return { comments, authors };
}

export async function addPostComment(input: {
  post_id: string;
  author_id: string;
  body: string;
}): Promise<CommunityCommentRow> {
  const table = rawDb.from("community_comments") as {
    insert: (row: { post_id: string; author_id: string; body: string }) => {
      select: (cols: string) => {
        single: () => Promise<{
          data: CommunityCommentRow | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  const { data, error } = await table
    .insert({
      post_id: input.post_id,
      author_id: input.author_id,
      body: input.body.trim(),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Could not post your reply.");
  }
  return data;
}

export async function deletePostComment(commentId: string): Promise<void> {
  const table = rawDb.from("community_comments") as {
    delete: () => {
      eq: (col: string, val: string) => Promise<{
        error: { code?: string; message?: string } | null;
      }>;
    };
  };
  const { error } = await table.delete().eq("id", commentId);
  if (error) throw new Error(error.message || "Could not delete reply.");
}

// ---------------------------------------------------------------------------
// Extra emoji reactions for posts & comments
// ---------------------------------------------------------------------------
async function fetchReactionsGeneric(
  rpcName: "get_community_post_reaction_counts" | "get_community_comment_reaction_counts",
  rpcParam: "p_post_ids" | "p_comment_ids",
  tableName: "community_post_reactions" | "community_comment_reactions",
  idCol: "post_id" | "comment_id",
  targetIds: string[],
  currentUserId: string | null
): Promise<{
  counts: ReactionCountsMap;
  mine: UserReactionsMap;
  available: boolean;
}> {
  const counts: ReactionCountsMap = new Map();
  const mine: UserReactionsMap = new Map();
  if (targetIds.length === 0) return { counts, mine, available: true };

  let available = true;
  try {
    const { data, error } = await rawDb.rpc(rpcName, { [rpcParam]: targetIds });
    if (error) {
      if (isMissingRelationError(error)) available = false;
    } else if (Array.isArray(data)) {
      for (const row of data as Array<Record<string, unknown>>) {
        const id = typeof row[idCol] === "string" ? row[idCol] : "";
        const reaction = typeof row["reaction"] === "string" ? (row["reaction"] as CommunityReaction) : null;
        const count = Number(row["count"]) || 0;
        if (!id || !reaction || count <= 0) continue;
        const existing = counts.get(id) ?? {};
        existing[reaction] = count;
        counts.set(id, existing);
      }
    }
  } catch {
    available = false;
  }

  if (currentUserId && available) {
    try {
      const table = rawDb.from(tableName) as {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            in: (c2: string, vals: string[]) => Promise<{
              data: Array<Record<string, unknown>> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
      const { data, error } = await table
        .select(`${idCol},reaction`)
        .eq("user_id", currentUserId)
        .in(idCol, targetIds);
      if (error && isMissingRelationError(error)) {
        available = false;
      } else {
        for (const row of data ?? []) {
          const id = typeof row[idCol] === "string" ? row[idCol] : "";
          const reaction = typeof row["reaction"] === "string" ? (row["reaction"] as CommunityReaction) : null;
          if (!id || !reaction) continue;
          const set = mine.get(id) ?? new Set<CommunityReaction>();
          set.add(reaction);
          mine.set(id, set);
        }
      }
    } catch {
      available = false;
    }
  }

  return { counts, mine, available };
}

export function fetchPostReactions(postIds: string[], currentUserId: string | null) {
  return fetchReactionsGeneric(
    "get_community_post_reaction_counts",
    "p_post_ids",
    "community_post_reactions",
    "post_id",
    postIds,
    currentUserId
  );
}

export function fetchCommentReactions(commentIds: string[], currentUserId: string | null) {
  return fetchReactionsGeneric(
    "get_community_comment_reaction_counts",
    "p_comment_ids",
    "community_comment_reactions",
    "comment_id",
    commentIds,
    currentUserId
  );
}

async function toggleReactionGeneric(
  tableName: "community_post_reactions" | "community_comment_reactions",
  idCol: "post_id" | "comment_id",
  targetId: string,
  userId: string,
  reaction: CommunityReaction,
  previousReaction: CommunityReaction | null
): Promise<void> {
  const table = rawDb.from(tableName) as {
    upsert: (
      row: Record<string, string>,
      opts: { onConflict: string }
    ) => Promise<{
      error: { code?: string; message?: string } | null;
    }>;
    delete: () => {
      eq: (c: string, v: string) => {
        eq: (c2: string, v2: string) => Promise<{
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  if (previousReaction === reaction) {
    const { error } = await table
      .delete()
      .eq(idCol, targetId)
      .eq("user_id", userId);
    if (error) {
      throw new Error(
        isMissingRelationError(error)
          ? "Apply migration 20261222154500_fix_reply_and_single_reaction.sql to enable reactions."
          : error.message || "Could not remove reaction."
      );
    }
  } else {
    const { error } = await table.upsert(
      {
        [idCol]: targetId,
        user_id: userId,
        reaction,
      },
      { onConflict: `${idCol},user_id` }
    );
    if (error) {
      throw new Error(
        isMissingRelationError(error)
          ? "Apply migration 20261222154500_fix_reply_and_single_reaction.sql to enable reactions."
          : error.message || "Could not save reaction."
      );
    }
  }
}

export function togglePostReaction(
  postId: string,
  userId: string,
  reaction: CommunityReaction,
  previousReaction: CommunityReaction | null
) {
  return toggleReactionGeneric(
    "community_post_reactions",
    "post_id",
    postId,
    userId,
    reaction,
    previousReaction
  );
}

export function toggleCommentReaction(
  commentId: string,
  userId: string,
  reaction: CommunityReaction,
  previousReaction: CommunityReaction | null
) {
  return toggleReactionGeneric(
    "community_comment_reactions",
    "comment_id",
    commentId,
    userId,
    reaction,
    previousReaction
  );
}

export async function fetchPublicArtistsDirectory(
  currentUserId: string | null
): Promise<{
  artists: ArtistProfile[];
  followerCounts: Map<string, number>;
  followingIds: Set<string>;
  followsAvailable: boolean;
}> {
  let artists: ArtistProfile[] = [];
  const followerCounts = new Map<string, number>();
  const followingIds = new Set<string>();
  let followsAvailable = true;

  try {
    const apTable = rawDb.from("artist_profiles") as {
      select: (cols: string) => {
        order: (col: string, opts: { ascending: boolean }) => {
          order: (col2: string, opts2: { ascending: boolean }) => {
            limit: (n: number) => Promise<{
              data: ArtistProfile[] | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    };
    const { data, error } = await apTable
      .select("*")
      .order("verified", { ascending: false })
      .order("display_name", { ascending: true })
      .limit(100);
    if (!error && Array.isArray(data)) {
      artists = data;
    }
  } catch {
    // Graceful if artist_profiles migration missing.
  }

  try {
    const { data, error } = await rawDb.rpc("get_artist_follower_counts");
    if (error) {
      if (isMissingRelationError(error)) followsAvailable = false;
    } else if (Array.isArray(data)) {
      for (const row of data as Array<{ artist_id: string; follower_count: number | string }>) {
        followerCounts.set(row.artist_id, Number(row.follower_count) || 0);
      }
    }
  } catch {
    followsAvailable = false;
  }

  if (currentUserId && followsAvailable) {
    try {
      const afTable = rawDb.from("artist_follows") as {
        select: (cols: string) => {
          eq: (col: string, val: string) => Promise<{
            data: Array<{ artist_id: string }> | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
      const { data, error } = await afTable.select("artist_id").eq("follower_id", currentUserId);
      if (error && isMissingRelationError(error)) {
        followsAvailable = false;
      } else {
        for (const r of data ?? []) followingIds.add(r.artist_id);
      }
    } catch {
      followsAvailable = false;
    }
  }

  return { artists, followerCounts, followingIds, followsAvailable };
}

export async function toggleArtistFollow(
  artistId: string,
  followerId: string,
  currentlyFollowing: boolean
): Promise<void> {
  const table = rawDb.from("artist_follows") as {
    insert: (row: { artist_id: string; follower_id: string }) => Promise<{
      error: { code?: string; message?: string } | null;
    }>;
    delete: () => {
      eq: (c: string, v: string) => {
        eq: (c2: string, v2: string) => Promise<{
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  if (currentlyFollowing) {
    const { error } = await table
      .delete()
      .eq("artist_id", artistId)
      .eq("follower_id", followerId);
    if (error) throw new Error(error.message || "Could not unfollow artist.");
  } else {
    const { error } = await table.insert({ artist_id: artistId, follower_id: followerId });
    if (error && error.code !== "23505") {
      throw new Error(error.message || "Could not follow artist.");
    }
  }
}

export async function submitCommunityReport(input: {
  reporter_id: string;
  post_id: string | null;
  comment_id: string | null;
  reason: CommunityReportReason;
  details: string;
}): Promise<void> {
  const table = rawDb.from("community_reports") as {
    insert: (row: typeof input) => Promise<{
      error: { code?: string; message?: string } | null;
    }>;
  };
  const { error } = await table.insert({
    ...input,
    details: input.details.trim(),
  });
  if (error) throw new Error(error.message || "Could not submit report.");
}

export async function fetchCommunityReports(): Promise<{
  reports: CommunityReportRow[];
  migrationMissing: boolean;
}> {
  const table = rawDb.from("community_reports") as {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => {
        limit: (n: number) => Promise<{
          data: CommunityReportRow[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };
  const { data, error } = await table
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingRelationError(error)) return { reports: [], migrationMissing: true };
    throw new Error(error.message || "Could not load moderation reports.");
  }
  return { reports: data ?? [], migrationMissing: false };
}

export async function resolveCommunityReport(
  reportId: string,
  status: CommunityReportStatus
): Promise<void> {
  const table = rawDb.from("community_reports") as {
    update: (row: { status: CommunityReportStatus }) => {
      eq: (col: string, val: string) => Promise<{
        error: { code?: string; message?: string } | null;
      }>;
    };
  };
  const { error } = await table.update({ status }).eq("id", reportId);
  if (error) throw new Error(error.message || "Could not update report status.");
}

export interface CommunityUnreadCounts {
  total: number;
  newPosts: number;
  newRequests: number;
  newComments: number;
  openReports: number;
}

export async function fetchCommunityUnreadCounts(
  sinceIso: string | null,
  includeAdminReports: boolean
): Promise<CommunityUnreadCounts> {
  const fallback: CommunityUnreadCounts = {
    total: 0,
    newPosts: 0,
    newRequests: 0,
    newComments: 0,
    openReports: 0,
  };

  // On a brand-new visitor with no timestamp yet, look back 7 days so truly recent activity lights up.
  const effectiveSince =
    sinceIso || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  type HeadCountResult = Promise<{
    count: number | null;
    error: { code?: string; message?: string } | null;
  }>;

  try {
    const postsTable = rawDb.from("community_posts") as {
      select: (
        cols: string,
        opts: { count: "exact"; head: true }
      ) => {
        gt: (c: string, v: string) => HeadCountResult;
        eq: (
          c: string,
          v: string
        ) => {
          eq: (c2: string, v2: string) => {
            gt: (c3: string, v3: string) => HeadCountResult;
          };
        };
      };
    };
    const commentsTable = rawDb.from("community_comments") as {
      select: (
        cols: string,
        opts: { count: "exact"; head: true }
      ) => {
        gt: (c: string, v: string) => HeadCountResult;
      };
    };
    const reportsTable = rawDb.from("community_reports") as {
      select: (
        cols: string,
        opts: { count: "exact"; head: true }
      ) => {
        eq: (c: string, v: string) => HeadCountResult;
      };
    };

    const [postsRes, reqRes, commentsRes, reportsRes] = await Promise.all([
      postsTable.select("id", { count: "exact", head: true }).gt("created_at", effectiveSince),
      postsTable
        .select("id", { count: "exact", head: true })
        .eq("category", "request")
        .eq("request_status", "open")
        .gt("created_at", effectiveSince),
      commentsTable.select("id", { count: "exact", head: true }).gt("created_at", effectiveSince),
      includeAdminReports
        ? reportsTable.select("id", { count: "exact", head: true }).eq("status", "open")
        : Promise.resolve({ count: 0, error: null }),
    ]);

    if (postsRes.error && isMissingRelationError(postsRes.error)) {
      return fallback;
    }

    const newPosts = postsRes.count ?? 0;
    const newRequests = reqRes.count ?? 0;
    const newComments = commentsRes.count ?? 0;
    const openReports = reportsRes.count ?? 0;

    return {
      total: newPosts + newComments + openReports,
      newPosts,
      newRequests,
      newComments,
      openReports,
    };
  } catch {
    return fallback;
  }
}
