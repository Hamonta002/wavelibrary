import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";

export function LibraryError({
  error,
  reset,
  message = "The library couldn't load. Please refresh.",
}: ErrorComponentProps & { message?: string }) {
  const router = useRouter();
  const detail = error instanceof Error && error.message ? error.message : null;

  return (
    <div role="alert" className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="text-base font-medium text-foreground">{message}</p>
      {detail && detail !== message && (
        <p className="mt-2 break-words text-xs text-muted-foreground">{detail}</p>
      )}
      <button
        type="button"
        onClick={() => void router.invalidate().then(reset)}
        className="mt-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}
