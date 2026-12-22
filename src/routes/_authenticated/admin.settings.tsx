import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { profileQuery } from "@/lib/admin-queries";
import { saveProfile } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth/auth-context";
import { fileExtension, formatFileSize, validateUpload } from "@/lib/admin-upload";
import {
  AdminError,
  AdminHeading,
  AdminLoading,
  AdminNotFound,
  AlertBanner,
  adminButton,
  adminCard,
  adminHead,
  adminInput,
  errorText,
} from "@/components/admin/admin-ui";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => adminHead("Administrator Settings"),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery()),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  notFoundComponent: AdminNotFound,
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(profileQuery());
  const { email, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const save = useServerFn(saveProfile);

  const [profileNotice, setProfileNotice] = useState("");
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [selectedAvatar, setSelectedAvatar] = useState<{ name: string; size: number } | null>(null);

  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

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
    setSelectedAvatar({ name: file.name, size: file.size });
    if (file.type.startsWith("image/")) {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
      setAvatarPreviewUrl(URL.createObjectURL(file));
    }
  }

  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      let path = data.avatar_path;
      const file = form.get("avatar");
      if (file instanceof File && file.size) {
        validateUpload(file, "avatar");
        path = `${data.id}/${crypto.randomUUID()}.${fileExtension(file.type)}`;
        const { error } = await supabase.storage
          .from("admin-avatars")
          .upload(path, file, { contentType: file.type });
        if (error) {
          throw new Error("Your avatar could not be uploaded.");
        }
      }
      return save({
        data: {
          display_name: String(form.get("display_name") ?? ""),
          avatar_path: path,
        },
      });
    },
    onSuccess: async () => {
      setProfileNotice("Your profile has been saved.");
      setSelectedAvatar(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "profile"] });
      await refreshProfile();
    },
  });

  async function passwordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const password = String(form.get("new_password") ?? "");
    const currentPassword = String(form.get("current_password") ?? "");
    setPasswordNotice("");
    setPasswordError("");

    if (password !== form.get("confirm_password")) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({
      password,
      current_password: currentPassword,
    });
    setBusy(false);

    if (error) {
      setPasswordError(
        "Password could not be changed. Check your current password and try again."
      );
    } else {
      setPasswordNotice("Your password has been changed.");
      element.reset();
    }
  }

  const previewAvatar = avatarPreviewUrl ?? data.avatarUrl;

  return (
    <>
      <AdminHeading
        eyebrow="Settings"
        title="Administrator settings"
        intro="Manage your private studio profile, password, and access overview."
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <form
          className={adminCard}
          onSubmit={(e) => {
            e.preventDefault();
            setProfileNotice("");
            mutation.mutate(new FormData(e.currentTarget));
          }}
        >
          <h2 className="mb-5 flex items-center gap-2 font-display text-lg font-semibold">
            <UserRound className="size-5 text-primary" aria-hidden="true" />
            Administrator profile
          </h2>

          <div className="mb-6 flex items-center gap-4 rounded-xl border border-border bg-background/60 p-4">
            {previewAvatar ? (
              <img
                src={previewAvatar}
                width={64}
                height={64}
                alt="Your administrator avatar"
                className="size-16 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <div className="grid size-16 shrink-0 place-items-center rounded-full border border-border bg-secondary text-primary">
                <UserRound className="size-6" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {data.display_name || "Administrator"}
              </p>
              <p className="mt-0.5 break-all text-xs text-muted-foreground">{email}</p>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="size-3" aria-hidden="true" />
                Verified administrator
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="display_name" className="mb-2 block text-xs font-medium">
                Display name
              </label>
              <input
                id="display_name"
                name="display_name"
                maxLength={100}
                defaultValue={data.display_name}
                placeholder="Studio Administrator"
                className={adminInput}
              />
            </div>

            <div>
              <label htmlFor="avatar" className="mb-2 block text-xs font-medium">
                Avatar image
              </label>
              <input
                id="avatar"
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
                  JPG, PNG, or WebP up to 5 MB. Stored privately for your account.
                </p>
              )}
            </div>
          </div>

          <button disabled={mutation.isPending} className={`${adminButton} mt-6`} type="submit">
            {mutation.isPending ? "Saving…" : "Save profile"}
          </button>

          {profileNotice && (
            <AlertBanner tone="success" className="mt-4">
              {profileNotice}
            </AlertBanner>
          )}
          {mutation.error && (
            <AlertBanner tone="error" className="mt-4">
              {errorText(mutation.error)}
            </AlertBanner>
          )}
        </form>

        <form className={adminCard} onSubmit={passwordSubmit}>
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
              { id: "current_password", label: "Current password", auto: "current-password" },
              { id: "new_password", label: "New password", auto: "new-password" },
              { id: "confirm_password", label: "Confirm new password", auto: "new-password" },
            ].map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className="mb-2 block text-xs font-medium">
                  {field.label}
                </label>
                <input
                  id={field.id}
                  name={field.id}
                  autoComplete={field.auto}
                  type={showPassword ? "text" : "password"}
                  minLength={field.id === "current_password" ? undefined : 12}
                  required
                  className={adminInput}
                />
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            Use at least 12 characters for your new password.
          </p>

          <button disabled={busy} className={`${adminButton} mt-6`} type="submit">
            {busy ? "Updating…" : "Change password"}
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
          Access & publishing security
        </h2>
        <p className="mt-2.5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
          Only accounts assigned the{" "}
          <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">
            admin
          </code>{" "}
          role in <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">public.user_roles</code>{" "}
          can access this workspace. There is no public administrator registration. Every server
          function verifies your JWT and checks{" "}
          <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">
            is_admin()
          </code>{" "}
          under Supabase Row Level Security. Drafts and audio files remain private until you
          publish the track.
        </p>
      </div>
    </>
  );
}
