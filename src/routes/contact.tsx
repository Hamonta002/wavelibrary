import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Mail, ShieldAlert } from "lucide-react";
import { DraftLegalNotice } from "@/components/common/DraftLegalNotice";
import { PageShell } from "@/components/common/PageShell";
import { pageHead } from "@/lib/seo";

const desc =
  "Draft contact page for licensing questions, track inquiries, or copyright and takedown notices.";

export const Route = createFileRoute("/contact")({
  head: () => pageHead("Contact (Draft)", desc, "/contact"),
  component: ContactPage,
});

const field =
  "mt-2 w-full rounded-xl border border-input bg-card px-4 py-3 text-sm text-foreground outline-hidden placeholder:text-muted-foreground focus:border-primary/70";

function ContactPage() {
  const [notice, setNotice] = useState(false);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(true);
  };

  return (
    <PageShell eyebrow="Contact · Draft" title="Get in touch" intro={desc}>
      <DraftLegalNotice />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form
          onSubmit={onSubmit}
          className="space-y-5 rounded-3xl border border-border bg-card/60 p-6 sm:p-8"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium text-foreground">
              Name
              <input required name="name" autoComplete="name" className={field} />
            </label>
            <label className="block text-sm font-medium text-foreground">
              Email
              <input required type="email" name="email" autoComplete="email" className={field} />
            </label>
          </div>
          <label className="block text-sm font-medium text-foreground">
            Topic
            <select name="topic" className={field}>
              <option>General question</option>
              <option>Licensing clarification</option>
              <option>Copyright / takedown notice</option>
              <option>Report a technical issue</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-foreground">
            Message
            <textarea required name="message" rows={6} className={field} />
          </label>
          <button
            type="submit"
            className="rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-glow"
          >
            Send message
          </button>
          {notice && (
            <p
              role="status"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"
            >
              Message delivery is not connected yet. Your message has <strong>not</strong> been
              sent or stored. Connect a backend email handler (or publish your real contact email)
              before launch.
            </p>
          )}
        </form>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Mail className="size-4 text-primary" aria-hidden="true" />
              Direct email (configure before launch)
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              [Add your verified support email address here, e.g. support@yourdomain.com, before
              publishing.]
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldAlert className="size-4 text-primary" aria-hidden="true" />
              Copyright or takedown requests
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Include the track title, exact page URL, and ownership details described in our{" "}
              <Link to="/copyright" className="text-primary hover:underline">
                Copyright and Takedown Policy
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
