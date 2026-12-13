/// <reference types="cypress" />

// Walks each tour with Next only and fails on any step that lost its spotlight
// (TourHost marks those `data-tour-fallback`), which catches a removed or renamed
// `data-tour` attribute. Needs a seeded stack with a published story to read.

const password = "tour-check-1234";

function newMember(label: string) {
  const email = `tour-${label}-${Date.now()}@e2e.local`;
  return cy.seedUser({ email, password }).then((uid) => {
    cy.login(email, password);
    return cy.wrap(uid);
  });
}

function tourStatus(win: Window, uid: string, tour: string): string | undefined {
  const saved = JSON.parse(win.localStorage.getItem(`tt.tour.${uid}`) ?? "{}");
  return saved[tour]?.status;
}

/** Clicks Next until the tour records itself complete; yields the steps shown. */
function walkTour(uid: string, tour: string, shown: string[] = []): Cypress.Chainable<string[]> {
  const prev = shown[shown.length - 1];
  return cy
    .window({ timeout: 30000 })
    .should((win) => {
      const doc = win.document;
      const step = doc.querySelector(".tt-tour-popover")?.getAttribute("data-tour-step");
      const moved =
        (!prev && doc.querySelector("#tour-welcome-title") !== null) ||
        (!!step && step !== prev) ||
        tourStatus(win, uid, tour) === "completed";
      expect(moved, `tour moved on from "${prev ?? "start"}"`).to.equal(true);
    })
    .then((win) => {
      const doc = win.document;
      if (tourStatus(win, uid, tour) === "completed") return cy.wrap(shown);

      if (!prev && doc.querySelector("#tour-welcome-title")) {
        clickUntil("Let's look around");
        return walkTour(uid, tour, [...shown, "welcome"]);
      }

      const popover = doc.querySelector(".tt-tour-popover") as HTMLElement;
      const step = popover.dataset.tourStep as string;
      expect(popover.dataset.tourFallback, `step "${step}" has its spotlight`).to.equal(
        undefined,
      );
      cy.get(".tt-tour-popover .driver-popover-next-btn").click();
      return walkTour(uid, tour, [...shown, step]);
    });
}

/** Pages through the welcome screen to its last panel, then leaves it. */
function clickUntil(lastLabel: string) {
  cy.get("[aria-labelledby=tour-welcome-title] button")
    .last()
    .invoke("text")
    .then((label) => {
      cy.get("[aria-labelledby=tour-welcome-title] button").last().click();
      if (label.trim() !== lastLabel) clickUntil(lastLabel);
    });
}

describe("onboarding tours keep their spotlights", () => {
  it("site tour, desktop", () => {
    newMember("site").then((uid) => {
      cy.visit("/?tour=site");
      walkTour(uid, "site").then((shown) => {
        expect(shown).to.include.members(["welcome", "guestbook", "stories-search", "reader"]);
        cy.location("pathname").should("eq", "/user-stories");
      });
    });
  });

  it("site tour, phone", () => {
    cy.viewport(375, 812);
    newMember("phone").then((uid) => {
      cy.visit("/?tour=site");
      walkTour(uid, "site").then((shown) => {
        // Hidden below sm/lg, so skipped as optional rather than shown unlit.
        expect(shown).not.to.include("guestbook-new-members");
        expect(shown).to.include("reader-settings");
      });
    });
  });

  it("editor tour, from the first-visit offer", () => {
    newMember("editor").then((uid) => {
      cy.createStory("Tour check");
      cy.contains("button", "Show me around", { timeout: 30000 }).click();
      walkTour(uid, "editor").then((shown) => {
        expect(shown).to.include.members(["canvas", "story-bible", "publish", "done"]);
      });
    });
  });
});
