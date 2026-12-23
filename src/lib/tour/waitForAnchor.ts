type WaitOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
  root?: ParentNode;
};

function isShown(el: Element): boolean {
  const box = el.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

/**
 * Resolves with the first visible match for `selector`, or null on timeout.
 * Routes are lazy and render skeletons first, so the anchor usually arrives
 * a few frames after navigation. Several matches (desktop and mobile
 * variants of one control) resolve to whichever is visible.
 */
export function waitForAnchor(
  selector: string,
  { timeoutMs = 8000, signal, root = document }: WaitOptions = {},
): Promise<Element | null> {
  return new Promise((resolve) => {
    const find = () =>
      Array.from(root.querySelectorAll(selector)).find(isShown) ?? null;

    if (signal?.aborted) return resolve(null);
    const now = find();
    if (now) return resolve(now);

    const finish = (el: Element | null) => {
      observer.disconnect();
      clearTimeout(timer);
      clearInterval(poll);
      signal?.removeEventListener("abort", onAbort);
      resolve(el);
    };
    const onAbort = () => finish(null);
    const check = () => {
      const el = find();
      if (el) finish(el);
    };

    const observer = new MutationObserver(check);
    observer.observe(root === document ? document.body : (root as Node), {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "data-tour"],
    });
    // Layout changes (an element growing from 0×0) don't always mutate the DOM.
    const poll = setInterval(check, 150);
    const timer = setTimeout(() => finish(null), timeoutMs);
    signal?.addEventListener("abort", onAbort);
  });
}
