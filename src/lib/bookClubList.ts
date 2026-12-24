import type { IClub, IClubBookSummary, IClubSummary } from "@/types/IClub";
import { hasBook } from "@/utils/bookMapping";

type ClubList = readonly IClubSummary[];

/** KEEP IN SYNC with bookClubCapacity in story-data's store/bookclubs.go. */
export const CLUB_CAPACITY = 10;

function bookOf(club: IClub | IClubSummary): IClubBookSummary | undefined {
  if ("memberCount" in club) return club.book;
  if (!hasBook(club.bookOfTheMonth)) return undefined;
  const { title, authors, imageLinks } = club.bookOfTheMonth.volumeInfo;
  return {
    title,
    authors: authors ?? [],
    ...(imageLinks?.thumbnail ? { thumbnail: imageLinks.thumbnail } : {}),
  };
}

/**
 * Reduces a full club to its list row. Create and edit answer with the full
 * club, and a story-data that predates `?view=summary` ignores the parameter
 * and lists full clubs too, so either shape may arrive here.
 */
export function toClubSummary(club: IClub | IClubSummary): IClubSummary {
  const memberCount =
    "memberCount" in club ? club.memberCount : club.members.length;
  const book = bookOf(club);
  return {
    id: club.id,
    name: club.name,
    description: club.description,
    image: club.image,
    category: club.category,
    activity: club.activity,
    creatorId: club.creatorId,
    memberCount,
    ...(club.meetUp ? { meetUp: club.meetUp } : {}),
    ...(book ? { book } : {}),
  };
}

export function filterClubs(clubs: ClubList, search: string): IClubSummary[] {
  const q = search.trim().toLowerCase();
  if (!q) return [...clubs];
  return clubs.filter((club) =>
    [
      club.name,
      club.description,
      club.category,
      club.book?.title,
      ...(club.book?.authors ?? []),
    ].some((field) => field?.toLowerCase().includes(q)),
  );
}

/** Splits the directory into the viewer's own clubs and everyone else's. */
export function splitByMembership(
  clubs: ClubList,
  myClubIds: readonly string[],
): { mine: IClubSummary[]; others: IClubSummary[] } {
  const ids = new Set(myClubIds);
  return {
    mine: clubs.filter((club) => ids.has(club.id)),
    others: clubs.filter((club) => !ids.has(club.id)),
  };
}

export type ClubListView =
  "loading" | "error" | "rows" | "no-matches" | "empty";

/**
 * "empty" invites the reader to found the first club, so it must mean the
 * server answered with none — never that the answer has not arrived or failed.
 * A failed background refresh keeps showing the rows already held.
 */
export function clubListView(
  query: { data: ClubList | undefined; isError: boolean },
  shownCount: number,
  search: string,
): ClubListView {
  if (query.data === undefined) return query.isError ? "error" : "loading";
  if (shownCount > 0) return "rows";
  return search.trim() ? "no-matches" : "empty";
}

// The list is served most-recently-updated first, so a created or edited club
// belongs at the head; anywhere else and the next refetch reorders the page.
export function withClubFirst(
  clubs: ClubList,
  club: IClubSummary,
): IClubSummary[] {
  return [club, ...clubs.filter((c) => c.id !== club.id)];
}

export function withoutClub(clubs: ClubList, clubId: string): IClubSummary[] {
  return clubs.filter((c) => c.id !== clubId);
}

export function withMemberCountChange(
  clubs: ClubList,
  clubId: string,
  delta: 1 | -1,
): IClubSummary[] {
  return clubs.map((club) =>
    club.id === clubId
      ? { ...club, memberCount: Math.max(0, club.memberCount + delta) }
      : club,
  );
}

/** The viewer's club ids after joining or leaving one. */
export function withMembership(
  clubIds: readonly string[],
  clubId: string,
  joined: boolean,
): string[] {
  const rest = clubIds.filter((id) => id !== clubId);
  return joined ? [...rest, clubId] : rest;
}
