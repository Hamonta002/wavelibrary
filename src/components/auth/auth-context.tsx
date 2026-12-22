import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { artistAvatarPublicUrl, fetchOwnArtistProfile } from "@/lib/community";

interface AuthState {
  ready: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  signedIn: boolean;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function fallbackNameFromEmail(email: string | null): string | null {
  if (!email) return null;
  const local = email.split("@")[0]?.trim();
  return local || email;
}

async function loadUserDisplayInfo(
  userId: string,
  email: string | null,
  isAdmin: boolean
): Promise<{ displayName: string | null; avatarUrl: string | null }> {
  let displayName: string | null = null;
  let avatarUrl: string | null = null;

  // 1. Check public artist profile (for musicians / accounts with Studio profiles)
  try {
    const artistRes = await fetchOwnArtistProfile(userId);
    if (artistRes.profile) {
      if (artistRes.profile.display_name?.trim()) {
        displayName = artistRes.profile.display_name.trim();
      }
      if (artistRes.profile.avatar_path) {
        avatarUrl = artistAvatarPublicUrl(artistRes.profile.avatar_path);
      }
    }
  } catch {
    // Ignore if artist_profiles migration hasn't been applied yet.
  }

  // 2. Check private profiles table (display name + signed admin avatar)
  if (!displayName || (!avatarUrl && isAdmin)) {
    try {
      const { data: profileRow } = await supabase
        .from("profiles")
        .select("display_name,avatar_path")
        .eq("id", userId)
        .maybeSingle();

      if (profileRow) {
        if (!displayName && profileRow.display_name?.trim()) {
          displayName = profileRow.display_name.trim();
        }
        if (!avatarUrl && isAdmin && profileRow.avatar_path) {
          const { data: signed, error: signErr } = await supabase.storage
            .from("admin-avatars")
            .createSignedUrl(profileRow.avatar_path, 3600);
          if (!signErr && signed?.signedUrl) {
            avatarUrl = signed.signedUrl;
          }
        }
      }
    } catch {
      // Ignore profile lookup errors gracefully.
    }
  }

  if (!displayName) {
    displayName = fallbackNameFromEmail(email);
  }
  return { displayName, avatarUrl };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({
    ready: false,
    userId: null as string | null,
    email: null as string | null,
    displayName: null as string | null,
    avatarUrl: null as string | null,
    signedIn: false,
    isAdmin: false,
  });
  const generation = useRef(0);
  const queryClient = useQueryClient();
  const router = useRouter();

  const apply = useCallback(async (session: Session | null) => {
    const serial = ++generation.current;
    const user = session?.user;
    if (!user) {
      setState({
        ready: true,
        userId: null,
        email: null,
        displayName: null,
        avatarUrl: null,
        signedIn: false,
        isAdmin: false,
      });
      return;
    }

    const { data, error } = await supabase.rpc("is_admin");
    const adminFlag = !error && data === true;
    const email = user.email ?? null;
    const info = await loadUserDisplayInfo(user.id, email, adminFlag);

    if (serial === generation.current) {
      setState({
        ready: true,
        userId: user.id,
        email,
        displayName: info.displayName,
        avatarUrl: info.avatarUrl,
        signedIn: true,
        isAdmin: adminFlag,
      });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) {
        return;
      }
      setTimeout(() => {
        if (!alive) return;
        void apply(session).then(() => {
          if (alive && event !== "INITIAL_SESSION") {
            void router.invalidate();
            if (event !== "SIGNED_OUT") {
              void queryClient.invalidateQueries();
            }
          }
        });
      }, 0);
    });

    return () => {
      alive = false;
      generation.current++;
      data.subscription.unsubscribe();
    };
  }, [apply, queryClient, router]);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await apply(data.session ?? null);
  }, [apply]);

  const value = useMemo<AuthState>(
    () => ({
      ...state,
      refreshProfile,
      signOut: async () => {
        await queryClient.cancelQueries();
        queryClient.clear();
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        ++generation.current;
        setState({
          ready: true,
          userId: null,
          email: null,
          displayName: null,
          avatarUrl: null,
          signedIn: false,
          isAdmin: false,
        });
      },
    }),
    [state, refreshProfile, queryClient]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
