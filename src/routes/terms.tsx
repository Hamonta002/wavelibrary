import { createFileRoute, Link } from "@tanstack/react-router";
import { DraftLegalNotice } from "@/components/common/DraftLegalNotice";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc = "Draft Terms of Service for using WaveLibrary, browsing music, and downloading licensed tracks.";

export const Route = createFileRoute("/terms")({
  head: () => pageHead("Terms of Service (Draft)", desc, "/terms"),
  component: TermsPage,
});

const sections = [
  {
    title: "1. Acceptance of Terms",
    body: "By accessing or using WaveLibrary, you agree to these Terms of Service and our Privacy Policy. If you do not agree, do not use the service. [Replace with legal entity name and governing country/state before launch.]",
  },
  {
    title: "2. What WaveLibrary Provides",
    body: "WaveLibrary is a curated catalog where visitors can browse, preview, and download music tracks made available by the platform operator. Availability of any track may change at any time, and tracks may be unpublished, updated, or removed without notice.",
  },
  {
    title: "3. Track-Specific Licensing",
    body: "Not all music on WaveLibrary is automatically copyright-free or universally royalty-free. Every track carries its own listed license name, license description, commercial-use permission, and attribution requirement. You are responsible for reviewing and complying with the exact license terms displayed on a track's detail page before using it.",
  },
  {
    title: "4. Permitted and Prohibited Conduct",
    body: "You may not attempt to bypass access controls, access unpublished or draft audio files, scrape private storage paths, impersonate WaveLibrary administrators, upload unauthorized content, interfere with platform security, or redistribute tracks in violation of their listed license.",
  },
  {
    title: "5. Intellectual Property & AI-Generated Content",
    body: "The WaveLibrary name, logo, interface design, and underlying software remain the property of the operator. Music tracks remain subject to the rights and terms stated on each track page. Where a track is created using AI tools, we mark it as AI-generated and disclose the generator name when available; copyright protection and commercial terms for AI-assisted works vary by jurisdiction and tool provider.",
  },
  {
    title: "6. No Warranty & Limitation of Liability",
    body: "WaveLibrary is provided “as is” without warranties of any kind, including uninterrupted availability or suitability for a particular legal purpose (such as broadcast clearance or Content ID disputes). To the fullest extent permitted by law, the operator is not liable for indirect or consequential damages arising from use of the site or any track. [Attorney review required for jurisdiction-specific clauses.]",
  },
  {
    title: "7. Changes & Termination",
    body: "These terms may be updated as WaveLibrary evolves (for example, if musician submissions or user accounts are added in the future). Continued use after updates are published constitutes acceptance of the revised terms.",
  },
];

function TermsPage() {
  return (
    <PageShell eyebrow="Legal · Draft" title="Terms of Service" intro={desc}>
      <DraftLegalNotice />
      <div className="max-w-3xl space-y-6">
        {sections.map((s) => (
          <section key={s.title} className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-foreground">{s.title}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </section>
        ))}
        <p className="text-sm text-muted-foreground">
          Related policies:{" "}
          <Link to="/license" className="text-primary hover:underline">
            Music License
          </Link>
          ,{" "}
          <Link to="/privacy" className="text-primary hover:underline">
            Privacy Policy
          </Link>
          ,{" "}
          <Link to="/copyright" className="text-primary hover:underline">
            Copyright & Takedown Policy
          </Link>
          , or{" "}
          <Link to="/contact" className="text-primary hover:underline">
            Contact
          </Link>
          .
        </p>
      </div>
    </PageShell>
  );
}
