import { describe, expect, it } from "vitest";
import type { IClub } from "../src/types/IClub";
import { clubInput } from "../src/routes/BookClub/bookClubRepo";

// story-data decodes book club writes with DisallowUnknownFields, so any extra
// key is a 400 for the whole request rather than a silently ignored field.
const fullClub: IClub = {
  id: "client-generated-uuid",
  name: "The Glass Cartographers",
  description: "d",
  image: "",
  members: ["user-alice"],
  category: "c",
  activity: "New",
  creatorId: "user-alice",
  meetUp: "Thursdays",
  bookOfTheMonth: {
    id: "b1",
    volumeInfo: { title: "Piranesi" },
  },
  discussionPrompts: [],
  polls: [],
};

describe("clubInput", () => {
  it("projects only accepted fields and defaults an omitted meetUp to empty string", () => {
    expect(clubInput(fullClub)).toEqual({
      name: "The Glass Cartographers",
      description: "d",
      image: "",
      category: "c",
      activity: "New",
      meetUp: "Thursdays",
    });

    const { meetUp: _, ...withoutMeetUp } = fullClub;
    expect(clubInput(withoutMeetUp as IClub).meetUp).toBe("");
  });
});
