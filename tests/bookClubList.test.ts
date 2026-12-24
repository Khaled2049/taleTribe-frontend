import { describe, expect, it } from "vitest";
import type { IClub, IClubSummary } from "@/types/IClub";
import { toClubSummary } from "@/lib/bookClubList";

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

  it("keeps the count a summary row already carries", () => {
    expect(toClubSummary(summary({ memberCount: 7 })).memberCount).toBe(7);
  });
});
