import { describe, expect, it } from "vitest";
import type { IClub, IClubSummary } from "@/types/IClub";
import {
  filterClubs,
  splitByMembership,
  toClubSummary,
} from "@/lib/bookClubList";

const summary = (overrides: Partial<IClubSummary> = {}): IClubSummary => ({
  id: "a",
  name: "a",
  description: "",
  image: "",
  category: "",
  activity: "",
  creatorId: "owner",
  memberCount: 1,
  ...overrides,
});

describe("toClubSummary", () => {
  const full: IClub = {
    id: "c1",
    name: "Club",
    description: "d",
    image: "",
    members: ["owner", "u1", "u2"],
    category: "Mystery",
    activity: "Weekly",
    creatorId: "owner",
    meetUp: "Thursdays",
    discussionPrompts: [],
    polls: [],
  };

  it("counts members of a full club, drops nested arrays, and omits blank meetup", () => {
    expect(toClubSummary(full)).toEqual({
      id: "c1",
      name: "Club",
      description: "d",
      image: "",
      category: "Mystery",
      activity: "Weekly",
      creatorId: "owner",
      memberCount: 3,
      meetUp: "Thursdays",
    });
    expect("meetUp" in toClubSummary({ ...full, meetUp: "" })).toBe(false);
  });

  it("names a full club's book without its description", () => {
    const withBook: IClub = {
      ...full,
      bookOfTheMonth: {
        id: "b1",
        volumeInfo: {
          title: "Dune",
          authors: ["Frank Herbert"],
          description: "long",
          imageLinks: { thumbnail: "https://example.com/d.jpg" },
        },
      },
    };
    expect(toClubSummary(withBook).book).toEqual({
      title: "Dune",
      authors: ["Frank Herbert"],
      thumbnail: "https://example.com/d.jpg",
    });
  });

  it("keeps the count a summary row already carries", () => {
    expect(toClubSummary(summary({ memberCount: 7 })).memberCount).toBe(7);
  });
});

describe("filterClubs", () => {
  it("matches the current book's title and author", () => {
    const reading = [
      summary({ id: "d", book: { title: "Dune", authors: ["Frank Herbert"] } }),
    ];
    expect(filterClubs(reading, "dune").map((c) => c.id)).toEqual(["d"]);
    expect(filterClubs(reading, "herbert").map((c) => c.id)).toEqual(["d"]);
  });
});

describe("splitByMembership", () => {
  it("keeps the directory's order on both sides", () => {
    const { mine, others } = splitByMembership(
      ["a", "b", "c", "d"].map((id) => summary({ id })),
      ["d", "b"],
    );
    expect(mine.map((c) => c.id)).toEqual(["b", "d"]);
    expect(others.map((c) => c.id)).toEqual(["a", "c"]);
  });
});
