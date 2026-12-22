import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Headphones, ShieldCheck, Sparkles } from "lucide-react";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc = "WaveLibrary is a free music library for creators, with clear licensing and honest labelling of AI-generated music.";

export const Route = createFileRoute("/about")({
  head: () => pageHead("About", desc, "/about"),
  component: AboutPage,
});

const points = [
  { icon: Headphones, title: "Curated, not crowded", text: "Every track is reviewed and added by hand, so you find quality music faster." },
  { icon: Download, title: "Free to download", text: "No subscriptions, no paywalls and no account needed to download music." },
  { icon: ShieldCheck, title: "Clear licensing", text: "Each track shows exactly how you can use it, in plain language." },
  { icon: Sparkles, title: "Honest about AI", text: "AI-generated tracks are always labelled, so you know how your music was made." },
];

function AboutPage() {
  return (
    <PageShell eyebrow="About" title="Music for every story" intro={desc}>
      <div className="grid gap-5 sm:grid-cols-2">
        {points.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-border bg-card p-6">
            <div className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" aria-hidden="true" /></div>
            <h2 className="mt-4 text-lg font-semibold text-foreground">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 max-w-3xl space-y-4 text-muted-foreground">
        <h2 className="text-2xl font-semibold text-foreground">How it works</h2>
        <p>Search or browse by category and mood, preview any track right in your browser, then download available tracks under the individual license terms shown on each track page.</p>
        <p>Today, every track is uploaded by the WaveLibrary team. In the future, we plan to welcome musicians to share their own work.</p>
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/music" className="rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground">Explore music</Link>
        <Link to="/license" className="rounded-full border border-border px-6 py-3 text-sm font-semibold text-foreground hover:bg-secondary">Read the license</Link>
      </div>
    </PageShell>
  );
}
