import { Link, Outlet, useRouterState, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BarChart3,
  FileAudio,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Send,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { LogoMark } from "@/components/layout/Logo";
import { useLibrary } from "@/components/music/library-context";
import { pendingSubmissionsCountQuery } from "@/lib/admin-queries";
import { AlertBanner, adminOutline } from "./admin-ui";

const NAV_LINKS = [
  { label: "Overview", to: "/admin", icon: LayoutDashboard },
  { label: "All Music", to: "/admin/tracks", icon: Library },
  { label: "Upload Music", to: "/admin/tracks/new", icon: Upload },
  { label: "Draft Music", to: "/admin/tracks", status: "draft", icon: FileAudio },
  { label: "Submissions", to: "/admin/tracks", status: "submitted", icon: Send },
  { label: "Published Music", to: "/admin/tracks", status: "published", icon: Radio },
  { label: "Analytics", to: "/admin/analytics", icon: BarChart3 },
  { label: "Settings", to: "/admin/settings", icon: Settings },
] as const;

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { email, signOut } = useAuth();
  const {
    seenSubmissionsCount,
    markSubmissionsSeen,
    syncSubmissionsSeenFloor,
  } = useLibrary();
  const navigate = useNavigate();
  const location = useRouterState({ select: (s) => s.location });
  const pendingQuery = useQuery({
    ...pendingSubmissionsCountQuery(),
    refetchInterval: 30_000,
  });
  const pendingCount = pendingQuery.data?.pending ?? 0;

  const searchObj =
    typeof location.search === "object" && location.search !== null
      ? (location.search as Record<string, unknown>)
      : {};
  const currentStatus = typeof searchObj["status"] === "string" ? searchObj["status"] : undefined;

  useEffect(() => {
    if (!pendingQuery.data) return;
    if (location.pathname === "/admin/tracks" && currentStatus === "submitted") {
      markSubmissionsSeen(pendingQuery.data.pending);
    } else {
      syncSubmissionsSeenFloor(pendingQuery.data.pending);
    }
  }, [
    pendingQuery.data,
    location.pathname,
    currentStatus,
    markSubmissionsSeen,
    syncSubmissionsSeenFloor,
  ]);

  const unseenSubmissions = Math.max(0, pendingCount - seenSubmissionsCount);

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await signOut();
      await navigate({ to: "/admin/login", replace: true });
    } catch {
      setError("Sign-out failed. Please try again.");
      setBusy(false);
    }
  }

  function isLinkActive(item: (typeof NAV_LINKS)[number]): boolean {
    const itemStatus = "status" in item ? item.status : undefined;
    if (item.to === "/admin/tracks") {
      if (itemStatus) {
        return location.pathname === "/admin/tracks" && currentStatus === itemStatus;
      }
      return (
        (location.pathname === "/admin/tracks" && !currentStatus) ||
        /^\/admin\/tracks\/[^/]+\/edit$/.test(location.pathname)
      );
    }
    return location.pathname === item.to;
  }

  function renderNavItems(isCompact: boolean, onNavigate?: () => void) {
    return (
      <nav aria-label="Admin" className="grid gap-1 px-2">
        {NAV_LINKS.map((item) => {
          const itemStatus = "status" in item ? item.status : undefined;
          const active = isLinkActive(item);
          const linkClassName = `flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${
            active
              ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_25%,transparent)]"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          } ${isCompact ? "justify-center px-0" : ""}`;
          const content = (
            <>
              <span className="relative shrink-0">
                <item.icon className="size-4" aria-hidden="true" />
                {isCompact && itemStatus === "submitted" && unseenSubmissions > 0 && (
                  <span
                    className="absolute -right-1 -top-1 size-2 rounded-full bg-sky-400 ring-2 ring-card"
                    aria-hidden="true"
                  />
                )}
              </span>
              {!isCompact && (
                <>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {itemStatus === "submitted" && unseenSubmissions > 0 && (
                    <span
                      className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-sky-300 ring-1 ring-sky-400/30"
                      aria-label={`${unseenSubmissions} new pending submissions`}
                    >
                      {unseenSubmissions > 99 ? "99+" : unseenSubmissions}
                    </span>
                  )}
                </>
              )}
            </>
          );
          if (item.to === "/admin/tracks") {
            return (
              <Link
                key={item.label}
                to="/admin/tracks"
                search={itemStatus ? { status: itemStatus } : {}}
                onClick={() => {
                  if (itemStatus === "submitted") markSubmissionsSeen(pendingCount);
                  onNavigate?.();
                }}
                aria-label={item.label}
                title={isCompact ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={linkClassName}
              >
                {content}
              </Link>
            );
          }
          return (
            <Link
              key={item.label}
              to={item.to}
              onClick={onNavigate}
              aria-label={item.label}
              title={isCompact ? item.label : undefined}
              aria-current={active ? "page" : undefined}
              className={linkClassName}
            >
              {content}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-drawer"
            onClick={() => setMobileOpen((v) => !v)}
            className={`${adminOutline} md:hidden`}
          >
            {mobileOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
            Menu
          </button>

          <button
            type="button"
            aria-label={collapsed ? "Expand admin sidebar" : "Collapse admin sidebar"}
            aria-expanded={!collapsed}
            aria-controls="admin-sidebar"
            onClick={() => setCollapsed((v) => !v)}
            className={`${adminOutline} hidden md:inline-flex`}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
            <span>{collapsed ? "Expand menu" : "Admin workspace"}</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300 sm:inline-flex">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Verified Admin
          </span>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            View website
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="admin-mobile-drawer"
          className="mb-5 rounded-2xl border border-border bg-card py-4 shadow-card md:hidden"
        >
          <div className="mb-3 flex items-center gap-3 border-b border-border px-4 pb-3">
            <LogoMark className="size-8" />
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-foreground">
                WaveLibrary <span className="text-primary">Studio</span>
              </p>
              <p className="truncate text-[11px] text-muted-foreground">{email}</p>
            </div>
          </div>
          {renderNavItems(false, () => setMobileOpen(false))}
          <div className="mt-3 border-t border-border px-2 pt-3">
            <button
              type="button"
              onClick={() => void logout()}
              disabled={busy}
              className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              <span>{busy ? "Signing out…" : "Logout"}</span>
            </button>
          </div>
        </div>
      )}

      <div
        className={`grid items-start gap-6 lg:gap-8 ${
          collapsed
            ? "grid-cols-1 md:grid-cols-[68px_minmax(0,1fr)]"
            : "grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)]"
        }`}
      >
        <aside
          id="admin-sidebar"
          className="sticky top-20 hidden rounded-2xl border border-border bg-card py-4 shadow-card/50 md:block"
        >
          <div
            className={`mb-3 flex items-center gap-3 border-b border-border px-4 pb-4 ${
              collapsed ? "justify-center px-2" : ""
            }`}
          >
            <LogoMark className="size-8 shrink-0" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-foreground">
                  WaveLibrary <span className="text-primary">Studio</span>
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Administrator dashboard
                </p>
              </div>
            )}
          </div>

          {renderNavItems(collapsed)}

          <div className="mt-4 border-t border-border px-2 pt-4">
            <button
              type="button"
              onClick={() => void logout()}
              disabled={busy}
              aria-label="Logout"
              title={collapsed ? "Logout" : undefined}
              className={`flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50 ${
                collapsed ? "justify-center px-0" : ""
              }`}
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{busy ? "Signing out…" : "Logout"}</span>}
            </button>
            {!collapsed && email && (
              <p className="mt-3 truncate px-3 text-[11px] text-muted-foreground" title={email}>
                {email}
              </p>
            )}
          </div>
        </aside>

        <section className="min-w-0">
          {error && (
            <AlertBanner tone="error" className="mb-5">
              {error}
            </AlertBanner>
          )}
          <Outlet />
        </section>
      </div>
    </div>
  );
}
