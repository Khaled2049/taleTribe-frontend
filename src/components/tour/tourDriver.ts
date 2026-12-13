import { driver, type Driver } from "driver.js";
import "driver.js/dist/driver.css";
import "./tour.css";

export type { Driver };

// Loaded on first use so driver.js stays out of the entry bundle.
export function createTourDriver(): Driver {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  return driver({
    animate: !reduceMotion,
    smoothScroll: !reduceMotion,
    // TourHost owns Esc, arrow keys and closing; driver's handlers assume its own step list.
    allowClose: false,
    allowKeyboardControl: false,
    overlayClickBehavior: "none",
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 8,
    popoverOffset: 12,
    popoverClass: "tt-tour-popover",
  });
}
