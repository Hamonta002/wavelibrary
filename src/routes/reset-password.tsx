import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  adminButton,
  adminHead,
  adminInput,
  AlertBanner,
} from "@/components/admin/admin-ui";

export const Route = createFileRoute("/reset-password")({
  head: () => adminHead("Set a new password"),
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  const [valid, setValid] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const recovery = hashParams.get("type") === "recovery";
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session && alive) {
        setValid(true);
        setReady(true);
      }
    });
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (!alive) return;
      if (recovery && sessionData.session) {
        setValid(true);
      }
      setReady(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirm")) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      setError("The password could not be updated. Request a new reset link and try again.");
    } else {
      setDone(true);
    }
  }

  return (
    <div className="relative overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-hero-glow" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-[calc(100vh-14rem)] max-w-md items-center px-4 py-12 sm:px-6">
        <div className="w-full rounded-3xl border border-border bg-card p-6 shadow-card sm:p-8">
          <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <KeyRound className="size-6" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Account recovery
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-foreground">
            Set a new password
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Choose a strong password for your WaveLibrary account.
          </p>

          <div className="mt-6">
            {!ready ? (
              <div role="status" className="space-y-3 py-2">
                <div className="h-4 w-36 animate-pulse rounded bg-muted" />
                <div className="h-11 w-full animate-pulse rounded-xl bg-muted" />
                <span className="sr-only">Checking reset link…</span>
              </div>
            ) : done ? (
              <div className="space-y-4">
                <AlertBanner tone="success">
                  Your password has been updated successfully.
                </AlertBanner>
                <Link to="/admin/login" className={`${adminButton} w-full`}>
                  Back to admin login
                </Link>
              </div>
            ) : !valid ? (
              <div className="space-y-4">
                <AlertBanner tone="warning">
                  This reset link is missing or has expired. Request a new link from Admin Login.
                </AlertBanner>
                <Link to="/admin/login" className={`${adminButton} w-full`}>
                  Go to Admin Login
                </Link>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-5">
                <div>
                  <label htmlFor="new-password" className="mb-2 block text-xs font-medium">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      name="password"
                      autoComplete="new-password"
                      type={showPassword ? "text" : "password"}
                      minLength={12}
                      required
                      className={`${adminInput} pr-11`}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Use at least 12 characters.</p>
                </div>

                <div>
                  <label htmlFor="confirm-password" className="mb-2 block text-xs font-medium">
                    Confirm password
                  </label>
                  <input
                    id="confirm-password"
                    name="confirm"
                    autoComplete="new-password"
                    type={showPassword ? "text" : "password"}
                    minLength={12}
                    required
                    className={adminInput}
                  />
                </div>

                {error && <AlertBanner tone="error">{error}</AlertBanner>}

                <button disabled={busy} className={`${adminButton} w-full`} type="submit">
                  {busy ? "Updating…" : "Update password"}
                </button>

                <Link
                  to="/admin/login"
                  className="flex items-center justify-center gap-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                  Back to Admin Login
                </Link>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
