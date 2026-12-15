import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Heading1, Heading2, List, Minus, Sparkles } from "lucide-react";

/** Replays a demo every `ms`; with reduced motion, shows its last frame only. */
function useLoop(ms: number): { cycle: number; still: boolean } {
  const still = useReducedMotion() ?? false;
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setCycle((c) => c + 1), ms);
    return () => clearInterval(timer);
  }, [ms, still]);
  return { cycle, still };
}

/** True once `ms` have passed in the current cycle (always true when still). */
function useAfter(ms: number, cycle: number, still: boolean): boolean {
  const [done, setDone] = useState(still);
  useEffect(() => {
    if (still) return;
    setDone(false);
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [ms, cycle, still]);
  return still || done;
}

const frame =
  "rounded-ns border border-ns-border bg-ns-bg p-3 font-ui text-xs text-ns-ink";

const MENU = [
  { label: "Heading 1", icon: Heading1 },
  { label: "Heading 2", icon: Heading2 },
  { label: "Scene Break", icon: Minus },
  { label: "Bullet List", icon: List },
];

export function SlashDemo() {
  const { cycle, still } = useLoop(5200);
  const picked = useAfter(1500, cycle, still);
  const at = (delay: number) =>
    still ? { duration: 0 } : { delay, duration: 0.25 };
  return (
    <div key={cycle} className={`${frame} relative h-[8.5rem]`} aria-hidden>
      <div className="flex items-center gap-0.5 font-body text-sm">
        <motion.span
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: [1, 1, 0] }}
          transition={
            still
              ? { duration: 0 }
              : { delay: 0.3, duration: 2.6, times: [0, 0.95, 1] }
          }
        >
          /
        </motion.span>
        <motion.span
          className="h-4 w-px bg-ns-ink"
          animate={still ? undefined : { opacity: [1, 0, 1] }}
          transition={{ repeat: Infinity, duration: 1 }}
        />
      </div>
      <motion.ul
        className="absolute left-3 top-8 w-40 rounded-ns border border-ns-border bg-ns-elevated py-1 shadow-ns"
        initial={still ? { opacity: 0 } : { opacity: 0, y: -4 }}
        animate={{ opacity: still ? 0 : [0, 1, 1, 0], y: 0 }}
        transition={
          still
            ? { duration: 0 }
            : { delay: 0.6, duration: 2.5, times: [0, 0.1, 0.9, 1] }
        }
      >
        {MENU.map(({ label, icon: Icon }, i) => (
          <li
            key={label}
            className={`flex items-center gap-2 px-2.5 py-1 transition-colors ${
              picked && i === 2 ? "bg-ns-accent-subtle text-ns-accent" : ""
            }`}
          >
            <Icon className="h-3.5 w-3.5 text-ns-ink-muted" />
            {label}
          </li>
        ))}
      </motion.ul>
      <motion.div
        className="absolute inset-x-3 top-12 flex items-center justify-center gap-3 font-body text-sm text-ns-ink-muted"
        initial={still ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={at(3.1)}
      >
        * &nbsp; * &nbsp; *
      </motion.div>
    </div>
  );
}

export function AssistantDemo() {
  const { cycle, still } = useLoop(7000);
  const show = (delay: number) => ({
    initial: still ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: still ? { duration: 0 } : { delay, duration: 0.3 },
  });
  return (
    <div
      key={cycle}
      className={`${frame} flex h-[9.5rem] flex-col gap-2`}
      aria-hidden
    >
      <motion.p
        {...show(0.2)}
        className="ml-auto max-w-[80%] rounded-ns bg-ns-surface px-2.5 py-1.5"
      >
        Does Mara know about the letter yet?
      </motion.p>
      <motion.div {...show(1.1)} className="flex items-start gap-1.5">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ns-accent" />
        <p className="text-ns-ink-secondary">
          Not yet. She finds it in chapter 4, so a hint in chapter 3 would set
          that up.
        </p>
      </motion.div>
      <motion.div
        {...show(2.4)}
        className="ml-5 flex items-center justify-between rounded-ns border border-ns-border bg-ns-elevated px-2.5 py-1.5"
      >
        <span className="text-ns-ink-muted">Suggested edit · chapter 3</span>
        <span className="rounded-ns bg-ns-accent px-2 py-0.5 font-medium text-ns-bg">
          Apply
        </span>
      </motion.div>
    </div>
  );
}
