import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { bookClubRepo } from "@/routes/BookClub/bookClubRepo";
import { bookClubQuery } from "@/hooks/queries/useBookClubQueries";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("bookClubQuery", () => {
  it("caches a missing club as null rather than leaving the query empty", async () => {
    vi.spyOn(bookClubRepo, "getBookClub").mockResolvedValue(undefined);
    const queryClient = new QueryClient();

    await queryClient.prefetchQuery(bookClubQuery("gone"));

    expect(queryClient.getQueryData(bookClubQuery("gone").queryKey)).toBeNull();
  });
});
