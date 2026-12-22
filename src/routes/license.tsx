import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Info, X } from "lucide-react";
import { DraftLegalNotice } from "@/components/common/DraftLegalNotice";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc =
  "Draft guide to how music licensing works on WaveLibrary. Always check the individual license terms shown on each track page.";

export const Route = createFileRoute("/license")({
  head: () => pageHead("Music License (Draft)", desc, "/license"),
  component: LicensePage,
});

const typicalAllowed = [
  "Use in personal projects (when listed under the track's license)",
  "Use in commercial or monetized projects ONLY when the track explicitly shows “Commercial use allowed”",
  "Synchronization with videos, podcasts, games, apps, or websites where permitted by the track's license description",
  "Editing, looping, or trimming the audio to fit your project where permitted by the track's license description",
];

const typicalNotAllowed = [
  "Selling, sublicensing, or redistributing the standalone audio file as-is",
  "Uploading a track to other stock music libraries or claiming authorship",
  "Registering a track with Content ID or similar rights-management systems without written permission",
  "Using a track for commercial projects when marked “Non-commercial use only”",
  "Using a track without credit when marked “Attribution required”",
  "Using a track in unlawful, hateful, or defamatory material",
];

const faq = [
  [
    "Are all tracks on WaveLibrary copyright-free or universally royalty-free?",
    "No. Tracks are NOT automatically copyright-free or universally royalty-free. Each track displays its own license name, license description, commercial-use permission, and attribution requirement. Always verify those exact terms on the track's page before publishing your project.",
  ],
  [
    "Do I need to credit the artist?",
    "It depends on the track. Tracks marked “Attribution required” require credit to the artist and source as described in that track's license terms. Tracks marked “No attribution required” do not require credit, though attribution is appreciated.",
  ],
  [
    "Can I use AI-generated tracks commercially?",
    "Only when the specific track shows “Commercial use allowed” AND after you confirm suitability for your use case and jurisdiction. AI-generated tracks are labeled clearly with generator details when provided. Copyright eligibility and third-party platform rules for AI-generated audio vary by country and tool terms.",
  ],
  [
    "What if a track's license changes later?",
    "Keep a record of the track title, URL, artist, download date, and listed license terms at the time you download it. [Attorney review required to finalize grant-date protection wording.]",
  ],
];

function LicensePage() {
  return (
    <PageShell eyebrow="Licensing · Draft" title="Music Licensing Guide" intro={desc}>
      <DraftLegalNotice />

      <div className="mb-8 flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-5 text-sm text-foreground">
        <Info className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <p className="leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground">Track-level terms always govern:</strong>{" "}
          This page summarizes how licensing works across WaveLibrary. If a track page specifies
          different permissions (for example, non-commercial use only or required attribution), the
          individual track's displayed license terms take precedence.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-6" aria-labelledby="ok">
          <h2 id="ok" className="text-lg font-semibold text-foreground">
            Commonly permitted (when listed)
          </h2>
          <ul className="mt-4 space-y-3">
            {typicalAllowed.map((a) => (
              <li key={a} className="flex gap-3 text-sm text-muted-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6" aria-labelledby="no">
          <h2 id="no" className="text-lg font-semibold text-foreground">
            Generally restricted
          </h2>
          <ul className="mt-4 space-y-3">
            {typicalNotAllowed.map((a) => (
              <li key={a} className="flex gap-3 text-sm text-muted-foreground">
                <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="mt-12 max-w-3xl" aria-labelledby="faq">
        <h2 id="faq" className="text-2xl font-semibold text-foreground">
          Common questions
        </h2>
        <dl className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card">
          {faq.map(([q, a]) => (
            <div key={q} className="p-6">
              <dt className="font-medium text-foreground">{q}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-muted-foreground">
          Questions about a specific track's permissions?{" "}
          <Link to="/contact" className="text-primary hover:underline">
            Contact us
          </Link>{" "}
          or review our{" "}
          <Link to="/copyright" className="text-primary hover:underline">
            Copyright & Takedown Policy
          </Link>
          .
        </p>
      </section>
    </PageShell>
  );
}
