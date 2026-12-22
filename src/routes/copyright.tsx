import { createFileRoute, Link } from "@tanstack/react-router";
import { DraftLegalNotice } from "@/components/common/DraftLegalNotice";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc = "Draft Copyright and Takedown Policy explaining how WaveLibrary responds to intellectual property concerns.";

export const Route = createFileRoute("/copyright")({
  head: () => pageHead("Copyright and Takedown Policy (Draft)", desc, "/copyright"),
  component: CopyrightPage,
});

const requiredDetails = [
  "Your full legal name and contact information (email address and optional postal address/phone).",
  "Identification of the copyrighted work or right you believe has been infringed.",
  "The exact WaveLibrary track title and page URL (e.g. /music/track-slug) you are reporting.",
  "A statement explaining why you believe the use is unauthorized.",
  "A statement that the information in your notice is accurate and that you are the rights owner or authorized to act on the owner's behalf.",
  "Your electronic or physical signature.",
];

function CopyrightPage() {
  return (
    <PageShell eyebrow="Legal · Draft" title="Copyright and Takedown Policy" intro={desc}>
      <DraftLegalNotice />
      <div className="max-w-3xl space-y-6">
        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">1. Respect for Rights Holders</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            WaveLibrary requires administrators to confirm distribution rights and supply license
            terms before any track can be published. However, if you believe a track on WaveLibrary
            infringes your copyright or other rights, please submit a takedown notice so we can
            review and act promptly.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">
            2. Information Required in a Takedown Notice
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            {requiredDetails.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">
            3. Designated Agent & Contact Details
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            [MANUAL CONFIGURATION REQUIRED: Insert your designated copyright agent name, verified
            takedown email address (e.g. copyright@yourdomain.com), and physical mailing address
            here. If operating under US DMCA safe harbor, register the designated agent with the
            U.S. Copyright Office before launch.]
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            You can also review the draft{" "}
            <Link to="/contact" className="text-primary hover:underline">
              Contact page
            </Link>
            .
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">
            4. Review, Removal & Counter-Notices
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            Upon receiving a complete notice, WaveLibrary may temporarily unpublish or disable
            access to the disputed track while reviewing the claim and rights documentation. If you
            believe material was removed in error, please submit a counter-notice with
            supporting evidence. [Finalize jurisdiction-specific statutory timelines and language
            with legal counsel before launch.]
          </p>
        </section>
      </div>
    </PageShell>
  );
}
