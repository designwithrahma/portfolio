import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowUpRight, Check, Copy, LoaderCircle, Send } from "lucide-react";
import { PORTFOLIO_CONFIG } from "@/config/portfolio";
import { usePortfolioContent } from "@/cms/PortfolioProvider";
import { SOCIAL_ICONS } from "../icons";
import { copyText } from "@/utils/clipboard";

const inputCls =
  "h-11 w-full rounded-[10px] border border-ink/12 bg-white px-3.5 text-[16px] sm:text-[14px] text-ink placeholder:text-ink/30 outline-none transition-colors focus:border-ink/45";

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

function safeContactLink(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function safeWebLink(value?: string) {
  const href = safeContactLink(value);
  if (!href) return undefined;
  return /^https?:/i.test(href) ? href : undefined;
}

type Status = "idle" | "sending" | "sent" | "error";

export function ContactWindow({ message, onMessageChange }: { message: string; onMessageChange: (value: string) => void }) {
  const { document, includeUnpublished } = usePortfolioContent();
  const contact = document.contact;
  const email = contact.email;
  const socials = contact.socials.filter((social) => (includeUnpublished || social.visibility === "published") && Boolean(safeContactLink(social.href)));
  const bookingUrl = safeWebLink(contact.bookingUrl);
  const formEndpoint = PORTFOLIO_CONFIG.contact.formEndpoint;
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const copyEmail = async () => {
    if (!email) return;
    try {
      if (!await copyText(email)) throw new Error("Copy failed");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === "sending" || status === "sent") return;

    const form = e.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") ?? "").trim();
    const senderEmail = String(values.get("email") ?? "").trim();
    const messageText = String(values.get("message") ?? "").trim();
    const endpoint = formEndpoint;

    if (!name || !senderEmail || !messageText) {
      setStatus("error");
      setError("Please complete every field before sending.");
      return;
    }
    if (!EMAIL_PATTERN.test(senderEmail)) {
      setStatus("error");
      setError("That email address does not look valid.");
      return;
    }
    if (messageText.length < 10) {
      setStatus("error");
      setError("Add a little more detail so I can reply properly.");
      return;
    }
    if (!endpoint && !email) {
      setStatus("error");
      setError("The owner has not configured a contact email address yet.");
      return;
    }

    setError(null);
    if (endpoint) {
      setStatus("sending");
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          body: new FormData(form),
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Message was not accepted.");
        setStatus("sent");
        form.reset();
        onMessageChange("");
        window.setTimeout(() => setStatus("idle"), 4000);
      } catch {
        setStatus("error");
        setError("Sending failed. Please email me directly instead.");
      }
      return;
    }

    /* Without an endpoint, hand off to the visitor's email client. */
    const subject = encodeURIComponent(`Portfolio enquiry from ${name}`);
    const body = encodeURIComponent(`${messageText}\n\nFrom: ${name} <${senderEmail}>`);
    setStatus("idle");
    window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="os-scroll h-full overflow-y-auto overscroll-contain">
      <div className="grid gap-10 px-5 pb-12 pt-6 md:grid-cols-[1fr_1.15fr] md:gap-12 md:px-9 md:pt-8">
        {/* ── left — the ask ── */}
        <div>
          <p className="text-[12px] font-medium text-ink/60">Contact — Say hello</p>

          <h2 className="mt-3 max-w-[18ch] text-[clamp(25px,3.4vw,34px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">
            Let's build something{" "}
            <em className="font-editorial font-normal italic">meaningful</em>.
          </h2>

          <p className="mt-4 max-w-[46ch] text-[14px] leading-[1.75] text-ink/68">
            {[contact.description, contact.availability, contact.replyTime].filter(Boolean).join(" ")}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {email ? (
              <>
                <a
                  href={`mailto:${email}`}
                  className="group inline-flex min-w-0 items-baseline gap-2 text-[clamp(14px,4vw,17px)] font-medium text-ink"
                >
                  <span className="break-all underline decoration-ink/25 underline-offset-[6px] transition-colors group-hover:decoration-ink">{email}</span>
                  <Send size={13} className="translate-y-[1px] text-ink/50 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
                <button
                  type="button"
                  onClick={copyEmail}
                  aria-label={`Copy ${email} to clipboard`}
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-[8px] border border-ink/12 text-ink/50 transition-colors hover:border-ink/40 hover:text-ink"
                >
                  {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                </button>
                <span aria-live="polite" className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-emerald-600">
                  {copied ? "Copied" : ""}
                </span>
              </>
            ) : <p className="text-sm text-ink/55">Email contact is not configured yet.</p>}
          </div>

          <div className="mt-8">
            <p className="text-[12px] font-medium text-ink/60">Elsewhere</p>
            <div className="mt-3">
              {socials.map((s) => {
                const Icon = SOCIAL_ICONS[s.id as keyof typeof SOCIAL_ICONS] ?? ArrowUpRight;
                const href = safeContactLink(s.href);
                if (!href) return null;
                return (
                  <a
                    key={s.id}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between border-b border-ink/[0.08] py-2.5 first:border-t"
                  >
                    <span className="flex items-center gap-2.5 text-[13px] font-medium text-ink/75 transition-colors group-hover:text-ink">
                      <Icon size={15} className="text-ink/45 transition-colors group-hover:text-ink" />
                      {s.label}
                    </span>
                    <span className="font-mono text-[10.5px] text-ink/40 transition-colors group-hover:text-ink/70">
                      {s.handle}
                    </span>
                  </a>
                );
              })}
            </div>
          </div>

          {contact.bookingLabel && (
            <p className="mt-7 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink/50">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {contact.bookingLabel}
            </p>
          )}
          {bookingUrl && (
            <a
              href={bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              Book an intro call
              <ArrowUpRight size={13} />
            </a>
          )}
        </div>

        {/* ── right — the form ── */}
        <form onSubmit={onSubmit} className="flex flex-col gap-5 md:pt-1">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-[12px] font-medium text-ink/65">
                Name
              </span>
              <input required name="name" autoComplete="name" placeholder="Ada Lovelace" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-2 block text-[12px] font-medium text-ink/65">
                Email
              </span>
              <input
                required
                type="email"
                name="email"
                autoComplete="email"
                placeholder="ada@studio.com"
                className={inputCls}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-2 block text-[12px] font-medium text-ink/65">
              Message
            </span>
            <textarea
              required
              name="message"
              value={message}
              onChange={(event) => onMessageChange(event.target.value)}
              rows={7}
              placeholder="What are we building? Timeline, budget range, references — anything helps."
              className="w-full resize-none rounded-[10px] border border-ink/12 bg-white px-3.5 py-3 text-[16px] sm:text-[14px] leading-[1.6] text-ink placeholder:text-ink/30 outline-none transition-colors focus:border-ink/45"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-[9px] border border-rose-600/25 bg-rose-50/70 px-3 py-2 text-[12px] leading-snug text-rose-800"
            >
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={status === "sending" || status === "sent"}
            className={[
              "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] text-[13px] font-medium transition-all active:translate-y-px disabled:cursor-default",
              status === "sent" ? "bg-emerald-600 text-white" : "bg-ink text-paper hover:bg-black",
            ].join(" ")}
          >
            {status === "sending" ? <><LoaderCircle className="animate-spin" size={14} /> Sending…</>
              : status === "sent" ? <><Check size={14} /> Message accepted</>
                : <>{formEndpoint ? "Send message" : "Continue in email"}<Send size={13} /></>}
          </button>

          <p className="text-center text-[12px] leading-5 text-ink/60">
            {formEndpoint
              ? "Your message will be submitted to the configured contact endpoint."
              : "This opens your email app with the message ready to send. Delivery is not reported by this portfolio."}
          </p>
        </form>
      </div>
    </div>
  );
}
