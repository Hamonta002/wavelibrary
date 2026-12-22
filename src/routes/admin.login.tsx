import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  LogOut,
  ArrowRight,
} from "lucide-react";
import { LogoMark } from "@/components/layout/Logo";
import { useAuth } from "@/components/auth/auth-context";
import { supabase } from "@/integrations/supabase/client";
import {
  adminButton,
  adminHead,
  adminInput,
  adminOutline,
  AlertBanner,
  errorText,
} from "@/components/admin/admin-ui";

export const Route = createFileRoute("/admin/login")({
  head: () => adminHead("Admin Login"),
  component: Page,
});

function Page() {
  const { ready, signedIn, isAdmin, email, signOut } = useAuth();
  const navigate = Route.useNavigate();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const address = String(form.get("email") ?? "").trim();
      if (mode === "forgot") {
        const { error: err } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (err) {
          throw new Error("The reset email could not be requested. Please try again.");
        }
        setNotice(
          "If this email has an account, a password reset link has been sent. Check your inbox and spam folder."
        );
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: address,
          password: String(form.get("password") ?? ""),
        });
        if (err) {
          throw new Error("That email or password is not correct. Please try again.");
        }
        const role = await supabase.rpc("is_admin");
        if (role.error || role.data !== true) {
          // Do not leave a non-admin account signed in on the admin login portal.
          await supabase.auth.signOut();
          throw new Error("This account does not have administrator access.");
        }
        await navigate({ to: "/admin" });
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  // Keep the admin portal discreet if a signed-in non-admin visits /admin/login directly.
  if (ready && signedIn && !isAdmin) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md items-center px-4 py-16">
        <div className="w-full rounded-3xl border border-border bg-card p-7 text-center shadow-card">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-secondary text-muted-foreground">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-semibold text-foreground">
            Private Area
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You do not have permission to access this page.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link to="/" className={adminButton}>
              Back to WaveLibrary
            </Link>
            <button
              type="button"
              className={adminOutline}
              onClick={() =>
                void signOut().catch(() => setError("Sign-out failed. Please try again."))
              }
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-hero-glow" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-[calc(100vh-14rem)] max-w-5xl items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[1.05fr_minmax(0,440px)]">
          <div className="hidden lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-xs font-medium text-primary">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Protected by role-based database security
            </div>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-foreground xl:text-5xl">
              Manage <span className="text-brand">WaveLibrary</span> with confidence.
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
              Upload new tracks, review drafts, verify licensing, and monitor real listening and
              download activity inside your private administrator workspace.
            </p>
            <div className="mt-8 grid max-w-md grid-cols-2 gap-3 text-xs text-muted-foreground">
              <div className="rounded-2xl border border-border bg-card/60 p-4">
                <p className="font-semibold text-foreground">Role-verified access</p>
                <p className="mt-1">
                  Every request is checked against Supabase RLS and{" "}
                  <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">
                    is_admin()
                  </code>
                  .
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card/60 p-4">
                <p className="font-semibold text-foreground">Private storage</p>
                <p className="mt-1">Draft artwork and audio remain hidden until you publish.</p>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card/95 p-6 shadow-card sm:p-8">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <LogoMark className="size-9" />
                <div>
                  <p className="font-display text-sm font-semibold text-foreground">
                    WaveLibrary <span className="text-primary">Studio</span>
                  </p>
                  <p className="text-xs text-muted-foreground">Administrator portal</p>
                </div>
              </div>
              <div className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary">
                <LockKeyhole className="size-5" aria-hidden="true" />
              </div>
            </div>

            <div className="mb-6">
              <h2 className="font-display text-2xl font-semibold text-foreground">
                {mode === "login" ? "Admin Login" : "Reset your password"}
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {mode === "login"
                  ? "Sign in with your verified administrator account."
                  : "Enter your account email and we will send a recovery link."}
              </p>
            </div>

            {!ready ? (
              <div role="status" className="space-y-3 py-4">
                <div className="h-4 w-40 animate-pulse rounded bg-muted" />
                <div className="h-11 w-full animate-pulse rounded-xl bg-muted" />
                <div className="h-11 w-full animate-pulse rounded-xl bg-muted" />
                <span className="sr-only">Checking your session…</span>
              </div>
            ) : signedIn && mode === "login" ? (
              <div className="space-y-4">
                <AlertBanner tone={isAdmin ? "success" : "error"}>
                  <p className="font-medium">
                    {isAdmin ? "Your workspace is ready" : "Administrator access required"}
                  </p>
                  <p className="mt-0.5 break-all text-xs opacity-90">{email}</p>
                </AlertBanner>
                {!isAdmin && (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    This account does not have the administrator role assigned in the database.
                    Sign out and use an authorized administrator account.
                  </p>
                )}
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {isAdmin && (
                    <Link to="/admin" className={`${adminButton} flex-1`}>
                      Open dashboard
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                  <button
                    type="button"
                    className={`${adminOutline} ${isAdmin ? "" : "w-full"}`}
                    onClick={() =>
                      void signOut().catch(() => setError("Sign-out failed. Please try again."))
                    }
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
                {error && <AlertBanner tone="error">{error}</AlertBanner>}
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-5">
                <div>
                  <label htmlFor="email" className="mb-2 block text-xs font-medium text-foreground">
                    Email address
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@example.com"
                    required
                    className={adminInput}
                  />
                </div>

                {mode === "login" && (
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label htmlFor="password" className="block text-xs font-medium text-foreground">
                        Password
                      </label>
                      <button
                        type="button"
                        className="text-xs font-medium text-primary hover:underline"
                        onClick={() => {
                          setMode("forgot");
                          setError("");
                          setNotice("");
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        required
                        className={`${adminInput} pr-11`}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {error && <AlertBanner tone="error">{error}</AlertBanner>}
                {notice && <AlertBanner tone="success">{notice}</AlertBanner>}

                <button disabled={busy} className={`${adminButton} w-full`} type="submit">
                  {busy
                    ? "Please wait…"
                    : mode === "login"
                      ? "Login to dashboard"
                      : "Send reset link"}
                </button>

                {mode === "forgot" && (
                  <button
                    type="button"
                    className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setMode("login");
                      setNotice("");
                      setError("");
                    }}
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    Back to sign in
                  </button>
                )}

                <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                  No public administrator registration. Access is verified securely by database role.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
