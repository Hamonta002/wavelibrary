import { AlertTriangle } from "lucide-react";

export function DraftLegalNotice({ lastUpdated = "December 22, 2026" }: { lastUpdated?: string }) {
  return (
    <div
      role="note"
      className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200 sm:p-5"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-semibold text-amber-100">
          Draft — Requires Human and Legal Review
        </p>
        <p className="text-xs leading-relaxed text-amber-200/90 sm:text-sm">
          This document is an initial template prepared for review before launch. It is not legal
          advice and must be reviewed, completed with your operator details (entity name,
          jurisdiction, and verified contact email), and approved by a qualified attorney before
          WaveLibrary goes live. Last draft update: {lastUpdated}.
        </p>
      </div>
    </div>
  );
}
