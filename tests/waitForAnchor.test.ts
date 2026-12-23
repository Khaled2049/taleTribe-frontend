// @vitest-environment happy-dom
// waitForAnchor observes the DOM, which Node lacks; only this file needs one.
import { afterEach, describe, expect, it, vi } from "vitest";
import { waitForAnchor } from "../src/lib/tour/waitForAnchor";

// happy-dom does no layout, so give elements a box unless marked collapsed.
function stubLayout() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const size = this.dataset.collapsed ? 0 : 10;
      return { width: size, height: size } as DOMRect;
    },
  );
}

const add = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  return host;
};

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("waitForAnchor", () => {
  it("resolves at once when the anchor is already there", async () => {
    stubLayout();
    add(`<button data-tour="x">x</button>`);
    expect(await waitForAnchor(`[data-tour="x"]`)).toBeInstanceOf(HTMLElement);
  });

  it("resolves when the anchor is added later", async () => {
    stubLayout();
    const found = waitForAnchor(`[data-tour="x"]`, { timeoutMs: 2000 });
    setTimeout(() => add(`<span data-tour="x"></span>`), 20);
    expect(await found).toBeInstanceOf(HTMLElement);
  });

  it("picks the visible one of several matches", async () => {
    stubLayout();
    add(`<a data-tour="x" data-collapsed="1" id="hidden"></a><a data-tour="x" id="shown"></a>`);
    expect((await waitForAnchor(`[data-tour="x"]`))?.id).toBe("shown");
  });

  it("waits for a zero-size anchor to get a box", async () => {
    stubLayout();
    const host = add(`<a data-tour="x" data-collapsed="1"></a>`);
    const found = waitForAnchor(`[data-tour="x"]`, { timeoutMs: 2000 });
    setTimeout(() => delete (host.firstElementChild as HTMLElement).dataset.collapsed, 20);
    expect(await found).toBeInstanceOf(HTMLElement);
  });

  it("gives up with null after the timeout", async () => {
    vi.useFakeTimers();
    stubLayout();
    const found = waitForAnchor(`[data-tour="missing"]`, { timeoutMs: 500 });
    await vi.advanceTimersByTimeAsync(600);
    expect(await found).toBeNull();
  });

  it("resolves null when aborted", async () => {
    stubLayout();
    const abort = new AbortController();
    const found = waitForAnchor(`[data-tour="missing"]`, { signal: abort.signal });
    abort.abort();
    expect(await found).toBeNull();
  });
});
