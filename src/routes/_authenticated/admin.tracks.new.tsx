import { createFileRoute } from "@tanstack/react-router";
import { Layers, Upload } from "lucide-react";
import { useState } from "react";
import { BulkTrackUploader } from "@/components/admin/BulkTrackUploader";
import { TrackEditor } from "@/components/admin/TrackEditor";
import { adminHead } from "@/components/admin/admin-ui";

export const Route = createFileRoute("/_authenticated/admin/tracks/new")({
  head: () => adminHead("Upload Music"),
  component: Page,
});

function Page() {
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("single");

  return (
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

      {uploadMode === "single" ? <TrackEditor /> : <BulkTrackUploader />}
    </div>
  );
}
