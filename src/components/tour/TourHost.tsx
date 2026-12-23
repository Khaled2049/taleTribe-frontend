import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { anchorSelector } from "@/lib/tour/anchors";
import {
  resumeIndex,
  shouldAutoStart,
  syncedTourProgressRepo,
} from "@/lib/tour/progress";
import { storyDataTours } from "@/lib/tour/storyDataTours";
import { isStoryEditorPath } from "@/lib/tour/editorTour";
import { startableTour, TOURS } from "@/lib/tour/tours";
import type { TourContext, TourProgress, TourStep } from "@/lib/tour/types";
import { waitForAnchor } from "@/lib/tour/waitForAnchor";
import { useTourStore } from "@/stores/tourStore";
import type { Driver } from "./tourDriver";
import { ResumeTourPill } from "./ResumeTourPill";
import { EditorTourOffer } from "./EditorTourOffer";

const routePath = (route: string) => route.split(/[?#]/)[0];

function AfterMount({ onMount }: { onMount: () => void }) {
  useEffect(onMount, [onMount]);
  return null;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/**
 * Plays the active tour: navigates to each step's route, waits for its
 * anchor, and spotlights it. Mounted once in NavbarWrapper so it outlives
 * route changes.
 */
// Below md the popover is a bottom sheet, so the target goes in the upper half.
function keepAboveSheet(element: Element, reposition: () => void) {
  if (!window.matchMedia("(max-width: 767px)").matches) return;
  const { top } = element.getBoundingClientRect();
  if (top >= 0 && top <= window.innerHeight * 0.4) return;
  element.scrollIntoView({ block: "start" });
  requestAnimationFrame(reposition);
}

export function TourHost() {
  const { user } = useAuthContext();
  const uid = user?.uid ?? null;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const run = useTourStore((s) => s.run);
  const dispatch = useTourStore((s) => s.dispatch);
  const setRecorder = useTourStore((s) => s.setRecorder);
  const setForget = useTourStore((s) => s.setForget);

  const repo = useMemo(
    () => (uid ? syncedTourProgressRepo(uid, storyDataTours) : null),
    [uid],
  );
  const values = useRef<Record<string, string>>({});
  const driverRef = useRef<Driver | null>(null);
  const mediaRoot = useRef<Root | null>(null);
  // Which step we navigated for, and which one reached the screen; together
  // they tell a tour-driven route change from the user leaving.
  const navigatedFor = useRef<string | null>(null);
  const shownFor = useRef<string | null>(null);
  const shownAt = useRef<string | null>(null);
  // Function routes resolved for this run, by step key; null = skip the step.
  const [routes, setRoutes] = useState<Record<string, string | null>>({});
  // Null until loaded for the signed-in user.
  const [progress, setProgress] = useState<TourProgress | null>(null);
  const [offerReady, setOfferReady] = useState(false);

  useEffect(() => {
    setProgress(null);
    if (!repo) {
      setRecorder(null);
      setForget(null);
      if (useTourStore.getState().run) dispatch({ type: "stop" });
      return;
    }
    setRecorder((tourId, record) => {
      void repo.save(tourId, record);
      setProgress((p) => (p ? { ...p, [tourId]: record } : p));
    });
    setForget((tourId) => {
      void repo.reset(tourId);
      setProgress((p) => {
        if (!p) return p;
        const next = { ...p };
        delete next[tourId];
        return next;
      });
    });
    let cancelled = false;
    void repo.load().then((progress) => {
      if (cancelled) return;
      setProgress(progress);
      if (useTourStore.getState().run) return;
      for (const tour of Object.values(TOURS)) {
        // A tip left half-seen simply shows again on its page.
        if (tour.autoStartOn) continue;
        const index = resumeIndex(tour, progress[tour.id]);
        if (index === null) continue;
        dispatch({
          type: "start",
          tourId: tour.id,
          total: tour.steps.length,
          index,
          paused: true,
        });
        return;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [repo, dispatch, setRecorder, setForget]);

  const requested = searchParams.get("tour");
  useEffect(() => {
    if (!requested || !uid) return;
    const tour = startableTour(requested, import.meta.env.DEV);
    setSearchParams(
      (params) => {
        params.delete("tour");
        return params;
      },
      { replace: true },
    );
    if (!tour) return;
    values.current = {};
    setRoutes({});
    dispatch({ type: "start", tourId: tour.id, total: tour.steps.length });
  }, [requested, uid, dispatch, setSearchParams]);

  const active = run && !run.paused ? run : null;
  const step: TourStep | undefined = active
    ? TOURS[active.tourId].steps[active.index]
    : undefined;
  const stepKey = active ? `${active.tourId}:${active.index}` : null;

  const makeCtx = useCallback(
    (): TourContext => ({
      uid: uid ?? "",
      navigate,
      values: values.current,
      setValue: (key, value) => {
        values.current[key] = value;
      },
    }),
    [uid, navigate],
  );

  const goNext = useCallback(() => {
    step?.onNext?.(makeCtx());
    dispatch({ type: "next" });
  }, [step, makeCtx, dispatch]);

  useEffect(() => {
    if (!run) {
      values.current = {};
      setRoutes({});
    }
  }, [run]);

  useEffect(() => {
    const hidePopover = () => {
      mediaRoot.current?.unmount();
      mediaRoot.current = null;
      driverRef.current?.destroy();
    };
    if (!active || !step || !stepKey || !uid) {
      navigatedFor.current = null;
      shownFor.current = null;
      hidePopover();
      return;
    }

    const ctx = makeCtx();
    let route: string | null | undefined;
    if (typeof step.route === "function") {
      if (!(stepKey in routes)) {
        let cancelled = false;
        void Promise.resolve()
          .then(() => (step.route as (c: TourContext) => unknown)(ctx))
          .catch(() => null)
          .then((resolved) => {
            if (cancelled) return;
            setRoutes((m) => ({
              ...m,
              [stepKey]: typeof resolved === "string" ? resolved : null,
            }));
          });
        return () => {
          cancelled = true;
        };
      }
      route = routes[stepKey];
      if (route === null) {
        dispatch({ type: "skipStep" });
        return;
      }
    } else {
      route = step.route;
    }

    const onPage = (path: string) =>
      step.matches ? step.matches(path) : !route || routePath(route) === path;

    if (route && !onPage(pathname)) {
      if (navigatedFor.current === stepKey) {
        // Left the step's page, or the route redirected (e.g. to sign-in).
        dispatch({ type: "pause" });
      } else {
        navigatedFor.current = stepKey;
        shownFor.current = null;
        navigate(route);
      }
      return;
    }
    navigatedFor.current = stepKey;
    if (shownFor.current === stepKey) {
      if (!route && shownAt.current !== pathname) dispatch({ type: "pause" });
      return;
    }

    if (step.screen) {
      hidePopover();
      shownFor.current = stepKey;
      shownAt.current = pathname;
      return;
    }

    const abort = new AbortController();
    const { index, total } = active;
    void (async () => {
      await step.beforeShow?.(ctx);
      if (abort.signal.aborted) return;

      const element = step.anchor
        ? await waitForAnchor(anchorSelector(step.anchor), {
            signal: abort.signal,
            timeoutMs: step.waitMs,
          })
        : null;
      if (abort.signal.aborted) return;
      if (step.anchor && !element && step.optional) {
        dispatch({ type: "skipStep" });
        return;
      }

      if (!driverRef.current) {
        const { createTourDriver } = await import("./tourDriver");
        if (abort.signal.aborted) return;
        driverRef.current = createTourDriver();
      }
      const last = index === total - 1;
      mediaRoot.current?.unmount();
      mediaRoot.current = null;
      driverRef.current.highlight({
        element: element ?? undefined,
        popover: {
          title: step.title,
          description: step.body,
          side: step.placement,
          showButtons: ["previous", "next", "close"],
          disableButtons: index === 0 ? ["previous"] : [],
          showProgress: total > 1,
          progressText: `${index + 1} of ${total}`,
          prevBtnText: "Back",
          nextBtnText: step.nextLabel ?? (last ? "Finish" : "Next"),
          closeBtnLabel: last ? "Close" : "Skip tour",
          onNextClick: goNext,
          onPrevClick: () => dispatch({ type: "back" }),
          onCloseClick: () => dispatch({ type: "stop" }),
          onPopoverRender: (popover) => {
            popover.wrapper.dataset.tourStep = step.id;
            const hint = document.createElement("p");
            hint.className = "tt-tour-keys";
            hint.setAttribute("aria-hidden", "true");
            hint.textContent = "← → to move · Esc to leave the tour";
            popover.footer.after(hint);
            // A required anchor that never appeared: shown centered instead.
            // The end-to-end tour check looks for this marker.
            if (step.anchor && !element) {
              popover.wrapper.dataset.tourFallback = step.anchor;
            }
            if (step.media) {
              const Media = step.media;
              const slot = document.createElement("div");
              slot.className = "tt-tour-media";
              popover.description.after(slot);
              mediaRoot.current = createRoot(slot);
              // Synchronous, so driver positions the popover at its final
              // height; a lazy demo repositions it once it has loaded.
              flushSync(() =>
                mediaRoot.current?.render(
                  <Suspense fallback={null}>
                    <Media />
                    <AfterMount onMount={() => driverRef.current?.refresh()} />
                  </Suspense>,
                ),
              );
            }
          },
        },
      });
      if (element) keepAboveSheet(element, () => driverRef.current?.refresh());
      shownFor.current = stepKey;
      shownAt.current = pathname;
    })();
    return () => abort.abort();
  }, [
    active,
    step,
    stepKey,
    uid,
    pathname,
    routes,
    navigate,
    makeCtx,
    goNext,
    dispatch,
  ]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target)) return;
      // A full-screen step pages through its own content with the arrow keys.
      if (step?.screen && event.key !== "Escape") return;
      const handlers: Record<string, () => void> = {
        ArrowRight: goNext,
        ArrowLeft: () => dispatch({ type: "back" }),
        Escape: () => dispatch({ type: "stop" }),
      };
      const handle = handlers[event.key];
      if (!handle) return;
      // Capture phase, so page shortcuts (the reader's arrow keys) don't fire too.
      event.preventDefault();
      event.stopPropagation();
      handle();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, step, goNext, dispatch]);

  useEffect(
    () => () => {
      mediaRoot.current?.unmount();
      driverRef.current?.destroy();
    },
    [],
  );

  // Offer the editor tour once, on a writer's first visit to a story's editor,
  // after the writer agreement gate has let them through to the page.
  const offerWanted =
    !run &&
    progress !== null &&
    !progress.editor &&
    isStoryEditorPath(pathname);
  useEffect(() => {
    setOfferReady(false);
    if (!offerWanted) return;
    const abort = new AbortController();
    void waitForAnchor(anchorSelector("editor-canvas"), {
      signal: abort.signal,
      timeoutMs: 30 * 60_000,
    }).then((el) => {
      if (el) setOfferReady(true);
    });
    return () => abort.abort();
  }, [offerWanted, pathname]);

  // A page tip starts itself the first time a member lands on its page.
  const tip =
    !run && progress !== null
      ? Object.values(TOURS).find(
          (t) =>
            t.autoStartOn?.(pathname) && shouldAutoStart(t, progress[t.id]),
        )
      : undefined;
  useEffect(() => {
    if (!tip) return;
    values.current = {};
    dispatch({ type: "start", tourId: tip.id, total: tip.steps.length });
  }, [tip, dispatch]);

  if (offerWanted && offerReady) {
    return (
      <EditorTourOffer
        onStart={() => {
          values.current = {};
          setRoutes({});
          dispatch({
            type: "start",
            tourId: "editor",
            total: TOURS.editor.steps.length,
          });
        }}
        onDecline={() =>
          useTourStore.getState().recorder?.("editor", {
            status: "dismissed",
            stepId: null,
            version: TOURS.editor.version,
          })
        }
      />
    );
  }

  if (run?.paused) {
    return (
      <ResumeTourPill
        onResume={() => dispatch({ type: "resume" })}
        onDismiss={() => dispatch({ type: "stop" })}
      />
    );
  }
  const Screen = step?.screen;
  if (!Screen) return null;
  return (
    <Suspense fallback={null}>
      <Screen onNext={goNext} onSkip={() => dispatch({ type: "stop" })} />
    </Suspense>
  );
}
