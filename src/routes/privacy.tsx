import { createFileRoute, Link } from "@tanstack/react-router";
import { DraftLegalNotice } from "@/components/common/DraftLegalNotice";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc = "Draft Privacy Policy explaining what information WaveLibrary processes and how it is protected.";

export const Route = createFileRoute("/privacy")({
  head: () => pageHead("Privacy Policy (Draft)", desc, "/privacy"),
  component: PrivacyPage,
});

const sections = [
  {
    title: "1. Overview",
    body: "WaveLibrary respects your privacy. Visitors can browse, search, preview, and download published music without creating an account. [Insert legal operator name, postal address, and Data Protection contact email before launch.]",
  },
  {
    title: "2. Information Processed",
    body: "For public visitors, WaveLibrary does not require registration or collect profile data. We record aggregate play and download counts per track when a preview or download link is issued. Standard server and hosting logs (such as IP address, user agent, and timestamp) may be processed temporarily by our infrastructure providers for security and reliability.",
  },
  {
    title: "3. Administrator Accounts",
    body: "Only authorized administrators sign in using Supabase Authentication. Administrator email addresses, hashed credentials (managed by Supabase), display names, and optional private avatar images are stored solely to operate and secure the admin dashboard.",
  },
  {
    title: "4. Storage, Cookies & Local Browser Storage",
    body: "WaveLibrary uses browser storage strictly as needed to maintain authenticated administrator sessions. No third-party advertising trackers or marketing cookies are configured in the application. [Verify and update this section if you add analytics, CDN tools, or email services before launch.]",
  },
  {
    title: "5. Service Providers",
    body: "WaveLibrary relies on Supabase (database, authentication, private file storage, and Edge Functions) and your web hosting provider to deliver the site and issue short-lived signed audio URLs. External fonts may be requested from Google Fonts depending on deployment settings.",
  },
  {
    title: "6. Contact Form",
    body: "The current draft contact form does not transmit or store submitted messages until an email or backend handler is configured. Do not submit sensitive personal data through the placeholder form.",
  },
  {
    title: "7. Your Privacy Rights",
    body: "Depending on your jurisdiction (such as GDPR, UK GDPR, or CCPA/CPRA), you may have rights to access, correct, delete, or object to processing of your personal data. [Add concrete fulfillment timelines and contact instructions after legal review.]",
  },
];

function PrivacyPage() {
  return (
    <PageShell eyebrow="Legal · Draft" title="Privacy Policy" intro={desc}>
      <DraftLegalNotice />
      <div className="max-w-3xl space-y-6">
        {sections.map((s) => (
          <section key={s.title} className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold text-foreground">{s.title}</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </section>
        ))}
        <p className="text-sm text-muted-foreground">
          Questions about privacy? Visit{" "}
          <Link to="/contact" className="text-primary hover:underline">
            Contact
          </Link>{" "}
          or review our{" "}
          <Link to="/terms" className="text-primary hover:underline">
            Terms of Service
          </Link>
          .
        </p>
      </div>
    </PageShell>
  );
}
