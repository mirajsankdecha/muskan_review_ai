import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Stethoscope,
  Users,
  Sparkles,
  Zap,
  Wallet,
  Building2,
  Pill,
  ClipboardList,
  Droplet,
  Activity,
  Heart,
  Waves,
  ShieldCheck,
  Siren,
  RefreshCw,
  Check,
  Pencil,
  type LucideIcon,
} from "lucide-react";
import { generateReview, pickFallback, sanitize } from "@/lib/review.functions";

const ICONS: Record<string, LucideIcon> = {
  stethoscope: Stethoscope,
  users: Users,
  sparkles: Sparkles,
  zap: Zap,
  wallet: Wallet,
  building: Building2,
  pill: Pill,
  clipboard: ClipboardList,
  droplet: Droplet,
  activity: Activity,
  heart: Heart,
  waves: Waves,
  shield: ShieldCheck,
  siren: Siren,
};

const GOOGLE_REVIEW_URL =
  "https://www.google.com/search?q=Muskan+General+Hospital+Fathwadi+Ahmedabad+reviews";

type Chip = { label: string; icon: string };

const DEPARTMENT_DOCTORS: Record<string, string[]> = {
  "Gynecology / Obstetrics": ["Dr. Usha Shah"],
  "Pediatrics / Child Health": ["Dr. Ovesh Isani"],
  "Chest & Respiratory": ["Dr. Irbaz Turk"],
  "GI & HPB / Gastroenterology": ["Dr. Varun Bazaz"],
  "Heart Care / Lifestyle Disorders": ["Dr. Ankit Chellani"],
  "General Medicine": [],
};

function getDoctorsForDepartments(depts: string[]): string[] {
  const seen = new Set<string>();
  for (const dept of depts) {
    for (const doc of DEPARTMENT_DOCTORS[dept] ?? []) {
      seen.add(doc);
    }
  }
  return Array.from(seen);
}

const EXPERIENCES: Chip[] = [
  { label: "Caring Doctors", icon: "stethoscope" },
  { label: "Helpful Staff", icon: "users" },
  { label: "Cleanliness", icon: "sparkles" },
  { label: "Quick Care", icon: "zap" },
  { label: "Affordable", icon: "wallet" },
  { label: "Modern Care", icon: "building" },
];

const SERVICES: Chip[] = [
  { label: "Gynecology / Obstetrics", icon: "heart" },
  { label: "Pediatrics / Child Health", icon: "users" },
  { label: "Chest & Respiratory", icon: "waves" },
  { label: "GI & HPB / Gastroenterology", icon: "activity" },
  { label: "Heart Care / Lifestyle Disorders", icon: "shield" },
  { label: "General Medicine", icon: "stethoscope" },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Muskan General Hospital · Share your experience" },
      {
        name: "description",
        content:
          "Post a genuine Google review for Muskan General Hospital in Fathwadi, Near Juhapura, Ahmedabad. Personalize with one tap and share in seconds.",
      },
      { property: "og:title", content: "Muskan General Hospital · Share your experience" },
      {
        property: "og:description",
        content:
          "Help future patients — generate and post a heartfelt Google review for Muskan General Hospital in under 30 seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#0063B0" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  component: Home,
});

function getSeenReviews(): string[] {
  try {
    const raw = localStorage.getItem("muskan_seen_history");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function addSeenReview(rev: string) {
  try {
    const list = getSeenReviews();
    if (!list.includes(rev)) {
      const updated = [rev, ...list].slice(0, 50);
      localStorage.setItem("muskan_seen_history", JSON.stringify(updated));
    }
  } catch {
    /* ignore */
  }
}

function saveReviewToStorage(rev: string) {
  try {
    localStorage.setItem("muskan_saved_review", rev);
    addSeenReview(rev);
  } catch {
    /* ignore */
  }
}

function getCacheKey(exp: string[], srv: string[], docs: string[]) {
  return `muskan_cache_${[...exp].sort().join(",")}_${[...srv].sort().join(",")}_${[...docs].sort().join(",")}`;
}

function getCachedReview(exp: string[], srv: string[], docs: string[]): string | null {
  try {
    return localStorage.getItem(getCacheKey(exp, srv, docs));
  } catch {
    return null;
  }
}

function saveCachedReview(exp: string[], srv: string[], docs: string[], rev: string) {
  try {
    localStorage.setItem(getCacheKey(exp, srv, docs), rev);
  } catch {
    /* ignore */
  }
}

function Home() {
  const genFn = useServerFn(generateReview);
  const [review, setReview] = useState("");
  const [loading, setLoading] = useState(false);
  const [experiences, setExperiences] = useState<string[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const initialLoad = useRef(false);
  const reviewTextRef = useRef<HTMLParagraphElement | HTMLTextAreaElement | null>(null);

  const runGenerate = useCallback(
    async (expOverride?: string[], srvOverride?: string[]) => {
      const activeExp = expOverride ?? experiences;
      const activeSrv = srvOverride ?? services;
      const activeDocs = getDoctorsForDepartments(activeSrv);
      setLoading(true);
      const seen = getSeenReviews();
      try {
        const res = await genFn({
          data: {
            chips: activeExp,
            services: activeSrv,
            doctors: activeDocs,
            custom: "",
            usedReviews: seen,
          },
        });
        setReview(res.review);
        saveReviewToStorage(res.review);
        saveCachedReview(activeExp, activeSrv, activeDocs, res.review);
        setNotice(null);
      } catch (e) {
        console.error(e);
        const fallback = pickFallback(seen, activeDocs);
        setReview(fallback);
        saveReviewToStorage(fallback);
        setNotice("Couldn't reach server. Showing suggested review.");
      } finally {
        setLoading(false);
      }
    },
    [genFn, experiences, services],
  );

  // Generate a fresh, unique review on initial load.
  useEffect(() => {
    if (initialLoad.current) return;
    initialLoad.current = true;
    void runGenerate();
  }, [runGenerate]);

  const toggle =
    (kind: "exp" | "srv", setter: React.Dispatch<React.SetStateAction<string[]>>) =>
    (c: string) => {
      setter((prev) => {
        const isDeselecting = prev.includes(c);
        const next = isDeselecting ? prev.filter((x) => x !== c) : [...prev, c];
        if (!isDeselecting) {
          void runGenerate(kind === "exp" ? next : experiences, kind === "srv" ? next : services);
        }
        return next;
      });
    };

  const onCopyAndPost = async () => {
    // SINGLE SOURCE OF TRUTH: Read exact text rendered in UI element or state
    let domText = "";
    if (reviewTextRef.current) {
      domText =
        "value" in reviewTextRef.current
          ? reviewTextRef.current.value
          : reviewTextRef.current.innerText;
    }
    const textToCopy = (domText || review).replace(/\s+/g, " ").trim();

    console.log("[Single Source of Truth] Exact displayed review for clipboard:", textToCopy);

    // Keep storage in sync with what was copied
    if (textToCopy) {
      saveReviewToStorage(textToCopy);
      saveCachedReview(experiences, services, getDoctorsForDepartments(services), textToCopy);
    }

    // Write to Clipboard
    let copySuccessful = false;
    try {
      if (textToCopy) {
        await navigator.clipboard.writeText(textToCopy);
        copySuccessful = true;
      }
    } catch (err) {
      console.warn("[Clipboard API] Failed, trying fallback method:", err);
      try {
        const textArea = document.createElement("textarea");
        textArea.value = textToCopy;
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        copySuccessful = document.execCommand("copy");
        document.body.removeChild(textArea);
      } catch (fallbackErr) {
        console.error("[Clipboard Fallback] Failed:", fallbackErr);
      }
    }

    if (copySuccessful) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }

    // Redirect to Google Review page directly
    window.open(GOOGLE_REVIEW_URL, "_blank", "noopener,noreferrer");
  };

  const currentStep = useMemo(() => {
    if (experiences.length === 0) return 1;
    if (services.length === 0) return 2;
    return 3;
  }, [experiences.length, services.length]);

  return (
    <main className="mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden safe-top px-4 pb-[calc(env(safe-area-inset-bottom)+96px)]">
      {loading ? (
        <div
          className="fixed top-0 left-0 right-0 z-50 h-[3px] overflow-hidden bg-primary/15"
          aria-hidden
        >
          <div className="yt-loader-bar h-full w-full bg-primary" />
        </div>
      ) : null}
      {/* Header */}
      <header className="flex items-center gap-2.5 pt-0.5">
        <div
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] text-primary-foreground shadow-[var(--shadow-soft)]"
          style={{ backgroundImage: "var(--gradient-brand)" }}
          aria-hidden
        >
          <span className="font-display text-[15px] font-bold">M</span>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[15px] font-bold leading-tight text-primary">
            Muskan General Hospital
          </h1>
          <p className="truncate text-[10.5px] text-muted-foreground">
            Fathwadi, Near Juhapura · Ahmedabad
          </p>
        </div>
      </header>

      {/* Progress */}
      <Progress step={currentStep} />

      {/* Review card — centerpiece */}
      <section
        className="review-card relative mt-3 rounded-[22px] border border-border/60 p-4"
        aria-live="polite"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <StarRow size={15} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary/80">
              Google review · 5.0
            </span>
          </div>
          <button
            type="button"
            onClick={() => runGenerate()}
            disabled={loading}
            className="group inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2.5 text-[11px] font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
            aria-label="Regenerate review"
          >
            <RefreshCw
              size={12}
              strokeWidth={2.5}
              className={
                loading
                  ? "animate-spin"
                  : "transition-transform group-hover:rotate-180 duration-500"
              }
            />
            {loading ? "Writing" : "New"}
          </button>
        </div>

        {editing ? (
          <textarea
            ref={reviewTextRef}
            autoFocus
            value={review}
            onChange={(e) => {
              setReview(e.target.value);
            }}
            onBlur={() => setEditing(false)}
            rows={4}
            className="mt-2.5 w-full resize-none rounded-lg bg-transparent font-display text-[15px] leading-snug text-foreground focus:outline-none"
          />
        ) : loading ? (
          <div className="mt-3 space-y-2.5 py-1" aria-label="Writing your review">
            <div
              className="h-3.5 w-full rounded-full bg-primary/15 animate-pulse"
              style={{ animationDelay: "0ms" }}
            />
            <div
              className="h-3.5 w-11/12 rounded-full bg-primary/15 animate-pulse"
              style={{ animationDelay: "150ms" }}
            />
            <div
              className="h-3.5 w-4/5 rounded-full bg-primary/15 animate-pulse"
              style={{ animationDelay: "300ms" }}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-2.5 block w-full text-left"
            aria-label="Edit review"
          >
            <p ref={reviewTextRef} className="font-display text-[15px] leading-snug text-foreground">
              {review || "Preparing a heartfelt review for you…"}
            </p>
          </button>
        )}

        <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2 text-[10px] text-muted-foreground">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 font-medium text-primary/80 transition hover:text-primary"
          >
            <Pencil size={10} strokeWidth={2.5} />
            {editing ? "Done editing" : "Tap to edit"}
          </button>
          {loading ? (
            <span>Writing your review...</span>
          ) : notice ? (
            <span className="max-w-[60%] truncate pl-2 text-right">{notice}</span>
          ) : (
            <span>{review.split(/\s+/).filter(Boolean).length} words</span>
          )}
        </div>
      </section>

      {/* Experience */}
      <ChipSection
        title="Your experience"
        step={1}
        chips={EXPERIENCES}
        selected={experiences}
        onToggle={toggle("exp", setExperiences)}
      />

      {/* Service */}
      <ChipSection
        title="Department visited"
        step={2}
        chips={SERVICES}
        selected={services}
        onToggle={toggle("srv", setServices)}
      />

      {/* Floating CTA */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-[480px] justify-center px-4"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="cta-halo pointer-events-auto w-full">
          <button
            type="button"
            onClick={onCopyAndPost}
            disabled={loading || !review}
            className="google-btn relative flex min-h-[54px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-[18px] px-4 text-[15px] font-semibold disabled:opacity-60"
            style={{
              fontFamily: '"Google Sans", Roboto, system-ui, -apple-system, sans-serif',
              letterSpacing: "0.15px",
            }}
            aria-label="Copy review and post on Google"
          >
            <span className="google-btn__shine" aria-hidden />
            {copied ? (
              <span className="relative flex items-center gap-2">
                <Check size={18} strokeWidth={2.75} />
                Copied — opening Google
              </span>
            ) : (
              <span className="relative flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm">
                  <GoogleGIcon />
                </span>
                Copy &amp; Post on Google
              </span>
            )}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
            Copied to clipboard · paste on the next screen
          </p>
        </div>
      </div>
    </main>
  );
}

function Progress({ step }: { step: number }) {
  const labels = ["Experience", "Service", "Post"];
  return (
    <div className="mt-2.5 flex items-center gap-1.5">
      {labels.map((label, i) => {
        const n = i + 1;
        const done = step > n;
        const active = step === n;
        return (
          <div key={label} className="flex flex-1 items-center gap-1.5">
            <div
              className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-bold transition-all ${
                done
                  ? "bg-primary text-primary-foreground"
                  : active
                    ? "bg-primary text-primary-foreground ring-4 ring-primary/15"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {done ? <Check size={9} strokeWidth={3.5} /> : n}
            </div>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider ${
                active ? "text-primary" : done ? "text-foreground/70" : "text-muted-foreground"
              }`}
            >
              {label}
            </span>
            {i < labels.length - 1 && (
              <div className="h-px flex-1 bg-gradient-to-r from-border to-transparent" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function StarRow({ size = 14 }: { size?: number }) {
  return (
    <div className="flex shrink-0 items-center gap-[1px]" aria-label="5 star rating">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <path
            fill="#FBBC05"
            d="M12 2.5l2.9 6.3 6.9.7-5.2 4.7 1.5 6.8L12 17.6 5.9 21l1.5-6.8L2.2 9.5l6.9-.7L12 2.5z"
          />
        </svg>
      ))}
    </div>
  );
}

function GoogleGIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#4285F4"
        d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24c0 3.55.85 6.91 2.34 9.88l7.35-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"
      />
    </svg>
  );
}

function ChipSection({
  title,
  step,
  chips,
  selected,
  onToggle,
}: {
  title: string;
  step: number;
  chips: { label: string; icon: string }[];
  selected: string[];
  onToggle: (c: string) => void;
}) {
  return (
    <section className="mt-3">
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          Step {step}
        </span>
        <span className="h-px flex-1 bg-border/60" />
        <span className="text-[10.5px] font-semibold text-foreground/85">{title}</span>
        {selected.length > 0 && (
          <span className="rounded-full bg-primary/10 px-1.5 py-[1px] text-[9.5px] font-semibold text-primary">
            {selected.length}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => {
          const active = selected.includes(c.label);
          const Icon = ICONS[c.icon];
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onToggle(c.label)}
              className={`chip inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-medium transition-all duration-200 active:scale-[0.94] ${
                active
                  ? "chip--active border-primary bg-primary text-primary-foreground shadow-[0_6px_16px_-8px_color-mix(in_oklab,var(--primary)_60%,transparent)]"
                  : "border-border bg-card text-foreground/85 hover:border-primary/40 hover:bg-primary-soft/40"
              }`}
              aria-pressed={active}
            >
              {Icon && <Icon size={13} strokeWidth={2.3} />}
              {c.label}
              {active && <Check size={11} strokeWidth={3} className="-mr-0.5 opacity-90" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
