/// <reference types="cypress" />
export {};

// Paragraph comments in the chapter reader. story-data's Go tests cover
// anchoring and edits; this covers the bubble, the panel and deep links, which
// depend on the reader numbering paragraphs the same way the server does.

const EMAIL = "paragraphs@e2e.local";
const PASSWORD = "e2e-password-123";
const CHAPTER = `<p>The caravan left at dawn.</p><h2>Salt</h2><p>The flats ran white to the horizon.</p><p>Nobody spoke of the well.</p>`;

type Row = Record<string, unknown>;

describe("Paragraph comments", () => {
  let uid: string;
  let storyId: string;
  let chapterId: string;
  let story: Row;

  const api = (args: {
    method?: string;
    path: string;
    body?: unknown;
    ifMatch?: number;
  }) =>
    cy.task<Row>("storyData", { uid, ...args }).then((row) => {
      if (row && row.__error) throw new Error(`story-data: ${row.body}`);
      return row;
    });

  const readerPath = (hash = "") =>
    `/story/${storyId}/read/${chapterId}${hash}`;

  const seedComment = (index: number, message: string) =>
    api({
      path: `/v1/public/stories/${storyId}/chapters/${chapterId}/paragraph-comments/summary`,
    }).then((summary) => {
      const paragraph = (summary.paragraphs as Row[])[index];
      return api({
        method: "POST",
        path: `/v1/stories/${storyId}/chapters/${chapterId}/paragraph-comments`,
        body: { message, paragraphIndex: index, anchor: paragraph.anchor },
      });
    });

  beforeEach(() => {
    cy.seedUser({ email: EMAIL, password: PASSWORD }).then((u) => {
      uid = u;
      api({ path: "/v1/me/writer-agreement" }).then((agreement) => {
        if (agreement.accepted) return;
        api({
          method: "POST",
          path: "/v1/me/writer-agreement",
          body: {
            termsVersion: agreement.termsVersion,
            privacyVersion: agreement.privacyVersion,
            attestationVersion: agreement.attestationVersion,
            agreeTerms: true,
            acknowledgePrivacy: true,
            attestRights: true,
            adult: true,
          },
        });
      });
      api({
        method: "POST",
        path: "/v1/stories",
        body: {
          title: "The Salt Road",
          description: "A caravan story.",
          authorName: "e2e",
          tags: [],
          published: true,
        },
      }).then((created) => {
        story = created;
        storyId = created.id as string;
        api({
          method: "POST",
          path: `/v1/stories/${storyId}/chapters`,
          body: { title: "Dawn", content: CHAPTER, position: 1 },
        }).then((chapter) => {
          chapterId = chapter.id as string;
          api({
            method: "PUT",
            path: `/v1/stories/${storyId}/chapters/${chapterId}/publication`,
            body: { published: true },
            ifMatch: chapter.revision as number,
          });
        });
      });
    });
    cy.login(EMAIL, PASSWORD);
  });

  it("comments on a paragraph from its bubble", () => {
    cy.visit(readerPath());
    // The heading is not a paragraph, so the third block is paragraph 1.
    cy.get("#p-1 [data-cy=paragraph-comment-bubble]", { timeout: 20000 })
      .should("have.attr", "data-count", "+")
      .click({ force: true });
    cy.get("[data-cy=paragraph-comment-panel]")
      .should("contain", "The flats ran white")
      .within(() => {
        cy.get("[data-cy=comment-input]").type("The white flats are vivid.");
        cy.get("[data-cy=comment-submit]").click();
        cy.get("[data-cy=comment]").should("contain", "The white flats");
      });
    cy.location("hash").should("eq", "#p-1");
    cy.get("#p-1 [data-cy=paragraph-comment-bubble]").should(
      "have.attr",
      "data-count",
      "1",
    );
  });

  it("opens the thread from a comment link", () => {
    seedComment(2, "What is in the well?").then((comment) => {
      cy.visit(readerPath(`#p-2/c-${comment.id}`));
      cy.get("[data-cy=paragraph-comment-panel]", { timeout: 20000 })
        .should("contain", "Nobody spoke of the well")
        .find(`#comment-${comment.id}`)
        .should("contain", "What is in the well?");
    });
  });

  it("keeps existing threads readable once the writer closes comments", () => {
    seedComment(0, "A strong first line.");
    cy.then(() =>
      api({
        method: "PATCH",
        path: `/v1/stories/${storyId}`,
        body: {
          title: story.title,
          description: story.description,
          authorName: story.authorName,
          tags: [],
          published: true,
          paragraphCommentsOpen: false,
        },
        ifMatch: story.revision as number,
      }),
    );
    cy.visit(readerPath());
    cy.get("#p-0 [data-cy=paragraph-comment-bubble]", { timeout: 20000 })
      .should("have.attr", "data-count", "1")
      .click({ force: true });
    cy.get("#p-1 [data-cy=paragraph-comment-bubble]").should("not.exist");
    cy.get("[data-cy=paragraph-comment-panel]").within(() => {
      cy.get("[data-cy=comment]").should("contain", "A strong first line.");
      cy.get("[data-cy=comment-input]").should("not.exist");
    });
  });
});
