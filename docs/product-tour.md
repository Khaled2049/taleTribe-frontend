# Onboarding tour

New members are shown around the site once, right after sign-up, and offered a
short editor tour the first time they open a story. Two pages the tour skips
(Book clubs, People) show a one-step tip on a member's first visit.

## Where things are

| What | Where |
|---|---|
| Tours as data | `src/lib/tour/siteTour.ts`, `editorTour.ts`, `tips.ts`, registered in `tours.ts` |
| Run state (pure reducer) | `src/lib/tour/run.ts`, held in `src/stores/tourStore.ts` |
| Rendering, routing, keys | `src/components/tour/TourHost.tsx`, mounted in `NavbarWrapper` |
| Spotlight and popover | driver.js, loaded lazily by `tourDriver.ts`; skin in `tour.css` |
| Targets | `data-tour` attributes, listed in `src/lib/tour/anchors.ts` |
| Progress | story-data `GET/PUT/DELETE /v1/me/tours` via `storyDataTours.ts`, cached in localStorage |

Some anchors live in `packages/reader-ui` as literal strings (search, chapter
title, paragraph comments, reader settings). They are KEEP IN SYNC with
`anchors.ts`.

## Starting a tour

- Sign-up finishes on `/?tour=site`.
- `?tour=site` or `?tour=editor` starts a tour from the beginning for any
  signed-in member; Help → Getting started links there.
- The editor offer appears on a story's editor page when the member has no
  `editor` record.
- A tip (a tour with `autoStartOn`) starts on its page when the member has no
  record for it. Help → "Show page tips again" deletes the tip records.

## Adding or changing a step

1. Add the anchor id to `TOUR_ANCHORS` and put `{...tourAnchor("id")}` on the
   element. The first *visible* match wins, so a desktop and a mobile copy can
   share an id.
2. Add the step to the tour. Mark it `optional` if its target can be absent
   (hidden at some widths, or only there with data); an optional step whose
   target doesn't appear is skipped. A required one is shown centred with no
   spotlight.
3. Bump the tour's `version` if the change should restart unfinished runs.
4. Run `yarn cy:tour` (below).

Copy: second person, one idea per step, about 25 words at most, and true of the
feature as built. Check claims against the code; the copy is easy to let drift.

## Checks

- `yarn test` covers the reducer, progress sync, definitions (every anchor
  registered and used, ids unique) and the release flag.
- `yarn cy:tour` walks the site tour at 1280 px and 375 px and the editor tour
  from its offer, clicking Next only, and fails on any step that lost its
  spotlight (`data-tour-fallback` on the popover). It runs against a stack
  already started with `./dev-new.sh`, which must have a published story with a
  released chapter. Unlike `yarn cy:run` it does not reset the emulators; it
  leaves `tour-*@e2e.local` members and a "Tour check" draft behind.

## Accessibility

driver.js gives the popover `role="dialog"`, labels, a polite live region and a
focus trap, and moves focus into the popover on each step. The welcome screen is its own
modal dialog with a Tab trap. ←/→ move and Esc leaves (hinted in the popover on
pointer devices). With reduced motion the welcome and the editor demos show
still frames and driver's animation is off. Below `md` the popover is a bottom
sheet and the target is scrolled into the upper part of the screen.

## Release

`VITE_ENABLE_PRODUCT_TOUR`: unset means on in dev and off in a build. Production
reads the `VITE_ENABLE_PRODUCT_TOUR` repository variable (default `'false'` in
`deploy.yml`); set it to `true` to turn the tour on, back to `false` to turn it
off. With it off, `TourHost` is not mounted, sign-up lands on `/` and Help hides
Getting started. Set `VITE_TOUR_SAMPLE_STORY_ID` to a published showcase story,
or the reader step uses the first story in discovery.

## How far people get

There is no analytics; `user_tours` in story-data is the record. A dismissed
row keeps the step the member left on.

```sql
-- Completion per tour
SELECT tour_id, status, count(*) FROM user_tours GROUP BY 1, 2 ORDER BY 1, 2;

-- Where members leave
SELECT tour_id, step_id, count(*) AS left_here
FROM user_tours WHERE status = 'dismissed'
GROUP BY 1, 2 ORDER BY left_here DESC;
```
