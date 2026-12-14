import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, MessageSquare, Sparkles, Star, Trophy, X } from "lucide-react";
import type { TourScreenProps } from "@/lib/tour/types";

type Panel = {
  title: string;
  body: string;
  art: (still: boolean) => ReactNode;
};

const line = (width: string, delay: number, still: boolean, accent = false) => (
  <motion.div
    key={`${width}-${delay}`}
    className={`h-2 rounded-full ${accent ? "bg-ns-accent opacity-60" : "bg-ns-border-strong"}`}
    style={{ width, originX: 0 }}
    initial={still ? false : { scaleX: 0 }}
    animate={{ scaleX: 1 }}
    transition={{ delay, duration: 0.5, ease: "easeOut" }}
  />
);

const pop = (delay: number, still: boolean) => ({
  initial: still ? false : { scale: 0, opacity: 0 },
  animate: { scale: 1, opacity: 1 },
  transition: { delay, type: "spring" as const, stiffness: 320, damping: 18 },
});

const PANELS: Panel[] = [
  {
    title: "Write",
    body: "A calm editor for chapters, with a story bible for your characters and places, and AI help only when you ask for it.",
    art: (still) => (
      <div className="relative w-52 rounded-ns-lg border border-ns-border bg-ns-elevated p-5 shadow-ns">
        <div className="mb-4 h-3 w-24 rounded-full bg-ns-ink-secondary" />
        <div className="flex flex-col gap-2.5">
          {line("100%", 0.2, still)}
          {line("92%", 0.5, still)}
          {line("96%", 0.8, still)}
          {line("70%", 1.1, still, true)}
        </div>
        <motion.div
          {...pop(1.5, still)}
          className="absolute -right-3 bottom-4 rounded-full bg-ns-accent p-1.5 text-ns-bg shadow-ns"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
        </motion.div>
      </div>
    ),
  },
  {
    title: "Publish",
    body: "Release chapters when they're ready. Drafts stay private until you say otherwise.",
    art: (still) => (
      <div className="flex items-end gap-2">
        {["bg-ns-teal", "bg-ns-gold", "bg-ns-border-strong"].map((tone, i) => (
          <div
            key={tone}
            className={`h-28 w-[4.5rem] rounded-ns ${tone}`}
            style={{ opacity: 0.55 - i * 0.12 }}
          />
        ))}
        <motion.div
          className="flex h-28 w-[4.5rem] flex-col justify-end rounded-ns bg-ns-accent p-2 shadow-ns-lg"
          initial={still ? false : { y: -70, x: 50, rotate: 12, opacity: 0 }}
          animate={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
          transition={{
            delay: 0.3,
            type: "spring",
            stiffness: 140,
            damping: 16,
          }}
        >
          <div className="mb-1 h-1.5 w-10 rounded-full bg-ns-bg opacity-80" />
          <div className="h-1.5 w-7 rounded-full bg-ns-bg opacity-60" />
        </motion.div>
      </div>
    ),
  },
  {
    title: "Find readers",
    body: "Readers like, rate and review your story, and can comment on a single paragraph that moved them.",
    art: (still) => (
      <div className="relative w-56 rounded-ns-lg border border-ns-border bg-ns-elevated p-5 shadow-ns">
        <div className="flex flex-col gap-2.5">
          {line("100%", 0, true)}
          {line("94%", 0, true)}
          <div className="flex items-center gap-2">
            {line("75%", 0, true, true)}
            <motion.span
              {...pop(0.4, still)}
              className="inline-flex items-center gap-0.5 rounded-md border border-ns-accent px-1 font-ui text-[10px] font-semibold text-ns-accent"
            >
              <MessageSquare className="h-2.5 w-2.5" aria-hidden />3
            </motion.span>
          </div>
          {line("88%", 0, true)}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-0.5 text-ns-gold">
            {[0, 1, 2, 3, 4].map((i) => (
              <motion.span key={i} {...pop(0.8 + i * 0.12, still)}>
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden />
              </motion.span>
            ))}
          </div>
          <motion.span {...pop(1.5, still)} className="text-ns-accent">
            <Heart className="h-4 w-4 fill-current" aria-hidden />
          </motion.span>
        </div>
      </div>
    ),
  },
  {
    title: "Join the tribe",
    body: "Sign each other's guestbooks, follow writers you like, and enter competitions judged by readers.",
    art: (still) => (
      <div className="relative h-36 w-56">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute left-0 w-44 rounded-ns border border-ns-border bg-ns-elevated p-3 shadow-ns"
            style={{ top: i * 26, left: i * 14 }}
            initial={still ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.25, duration: 0.4 }}
          >
            <div className="mb-1.5 flex items-center gap-1.5">
              <div className="h-4 w-4 rounded-full bg-ns-teal opacity-60" />
              <div className="h-1.5 w-14 rounded-full bg-ns-ink-muted" />
            </div>
            <div className="h-1.5 w-full rounded-full bg-ns-border-strong" />
          </motion.div>
        ))}
        <motion.div
          {...pop(1.1, still)}
          className="absolute bottom-0 right-0 rounded-full bg-ns-gold p-2.5 text-ns-bg shadow-ns-lg"
        >
          <Trophy className="h-5 w-5" aria-hidden />
        </motion.div>
      </div>
    ),
  },
];

export default function WelcomeIntro({ onNext, onSkip }: TourScreenProps) {
  const [index, setIndex] = useState(0);
  const still = useReducedMotion() ?? false;
  const nextRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const last = index === PANELS.length - 1;
  const panel = PANELS[index];

  useEffect(() => nextRef.current?.focus(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        // aria-modal doesn't stop Tab reaching the page underneath.
        const focusable =
          dialogRef.current?.querySelectorAll<HTMLElement>("button");
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const inside = dialogRef.current?.contains(document.activeElement);
        if (event.shiftKey && (!inside || document.activeElement === first)) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (!inside || document.activeElement === last)
        ) {
          event.preventDefault();
          first.focus();
        }
      } else if (event.key === "ArrowRight") {
        if (last) onNext();
        else setIndex((i) => i + 1);
      } else if (event.key === "ArrowLeft") {
        setIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, onNext]);

  return (
    <motion.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-welcome-title"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-ns-bg px-4"
      initial={still ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <button
        type="button"
        onClick={onSkip}
        aria-label="Skip the tour"
        className="absolute right-5 top-5 rounded-full p-2 text-ns-ink-muted transition-colors hover:bg-ns-surface-hover hover:text-ns-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>

      <div className="flex w-full max-w-md flex-col items-center text-center">
        <p className="mb-8 font-ui text-xs uppercase tracking-[0.2em] text-ns-ink-muted">
          Welcome to TheTaleTribe
        </p>

        <div className="flex h-44 items-center justify-center" aria-hidden>
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={still ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={still ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {panel.art(still)}
            </motion.div>
          </AnimatePresence>
        </div>

        <div aria-live="polite" className="mt-8 min-h-[8.5rem]">
          <h2
            id="tour-welcome-title"
            className="mb-3 font-heading text-4xl text-ns-ink"
          >
            {panel.title}
          </h2>
          <p className="font-body text-lg leading-relaxed text-ns-ink-secondary">
            {panel.body}
          </p>
        </div>

        <div
          className="mt-6 flex items-center gap-2"
          role="tablist"
          aria-label="Welcome pages"
        >
          {PANELS.map((p, i) => (
            <button
              key={p.title}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`${p.title} (${i + 1} of ${PANELS.length})`}
              onClick={() => setIndex(i)}
              className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent ${
                i === index
                  ? "w-6 bg-ns-accent"
                  : "w-2 bg-ns-border-strong hover:bg-ns-ink-muted"
              }`}
            />
          ))}
        </div>

        <div className="mt-8 flex items-center gap-3 font-ui">
          {!last && (
            <button
              type="button"
              onClick={onNext}
              className="rounded-ns px-4 py-2 text-sm font-medium text-ns-ink-secondary transition-colors hover:text-ns-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
            >
              Skip intro
            </button>
          )}
          <button
            ref={nextRef}
            type="button"
            onClick={() => (last ? onNext() : setIndex(index + 1))}
            className="rounded-ns bg-ns-accent px-6 py-2.5 text-sm font-medium text-ns-bg shadow-ns transition-colors hover:bg-ns-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ns-bg"
          >
            {last ? "Let's look around" : "Next"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
