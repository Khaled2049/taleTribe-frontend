import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useAuthIdentity } from "@novelsync/platform-auth";
import { SEOHead } from "@/components/seo/SEOHead";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/config/seo";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useBookClubs,
  useMyBookClubIds,
} from "@/hooks/queries/useBookClubQueries";
import {
  clubListView,
  filterClubs,
  splitByMembership,
} from "@/lib/bookClubList";
import { tourAnchor } from "@/lib/tour/anchors";
import { IClubSummary } from "@/types/IClub";
import BookClubCard from "./BookClubCard";
import CreateBookClub from "./CreateBookClub";

const NO_CLUBS: IClubSummary[] = [];
const NO_IDS: string[] = [];

// Mirrors BookClubCard's height so rows land where these were.
const ClubRowsSkeleton = () => (
  <div
    role="status"
    aria-label="Loading book clubs"
    className="animate-pulse divide-y divide-ns-border"
  >
    {["w-2/5", "w-3/5", "w-1/3", "w-1/2"].map((width) => (
      <div key={width} className="flex items-center gap-4 py-4">
        <div className="aspect-[2/3] w-11 rounded-ns bg-ns-surface-hover" />
        <div className="flex-1 space-y-2.5">
          <div className={`h-4 rounded-ns bg-ns-surface-hover ${width}`} />
          <div className="h-3 w-1/2 rounded-ns bg-ns-surface-hover" />
        </div>
      </div>
    ))}
  </div>
);

const ClubSection = ({
  title,
  clubs,
  joined,
}: {
  title?: string;
  clubs: IClubSummary[];
  joined: boolean;
}) =>
  clubs.length > 0 && (
    <section>
      {title && (
        <h2 className="mb-1 font-ui text-sm font-semibold text-ns-ink-secondary">
          {title}
        </h2>
      )}
      <ul className="divide-y divide-ns-border">
        {clubs.map((club) => (
          <BookClubCard key={club.id} club={club} joined={joined} />
        ))}
      </ul>
    </section>
  );

const Notice = ({
  title,
  children,
  role,
}: {
  title: string;
  children: React.ReactNode;
  role?: string;
}) => (
  <div className="py-20 text-center" role={role}>
    <p className="mb-2 font-heading text-2xl text-ns-ink">{title}</p>
    <div className="font-ui text-sm text-ns-ink-secondary">{children}</div>
  </div>
);

const BookClubs = () => {
  // Membership needs only the uid, which is known before the profile behind
  // `user` has loaded.
  const { uid } = useAuthIdentity();
  const { user } = useAuthContext();
  const clubsQuery = useBookClubs();
  const mineQuery = useMyBookClubIds(uid);
  const [isCreating, setIsCreating] = useState(false);
  const [search, setSearch] = useState("");

  const clubs = clubsQuery.data ?? NO_CLUBS;
  const filtered = useMemo(() => filterClubs(clubs, search), [clubs, search]);
  const { mine, others } = useMemo(
    () => splitByMembership(filtered, mineQuery.data ?? NO_IDS),
    [filtered, mineQuery.data],
  );

  const view = clubListView(
    {
      data: clubsQuery.data,
      // A retry in flight shows the skeleton again rather than a dead button.
      isError: clubsQuery.isError && !clubsQuery.isFetching,
    },
    filtered.length,
    search,
  );
  // Without the viewer's club ids every row would start under Discover and
  // then jump. If they fail to load, the directory still shows, unsplit.
  const isSorting = view === "rows" && !!uid && mineQuery.isLoading;

  return (
    <div className="min-h-screen">
      <SEOHead
        title={`Book Clubs - ${APP_NAME}`}
        description={`Join reading communities and book clubs on ${APP_NAME}. Read together, discuss stories, and connect with fellow readers.`}
        keywords={[
          "book clubs",
          "reading groups",
          "reading community",
          "book discussions",
        ]}
        url="/book-clubs"
        canonical="/book-clubs"
      />

      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 md:py-14">
        <header className="mb-6 flex items-center justify-between gap-4">
          <h1 className="font-heading text-4xl text-ns-ink">Book clubs</h1>
          {user && (
            <Button
              onClick={() => setIsCreating(true)}
              {...tourAnchor("book-clubs-start")}
            >
              Start a club
            </Button>
          )}
        </header>

        {clubs.length > 0 && (
          <div className="relative mb-8">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 text-ns-ink-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search book clubs"
              placeholder="Search by club, book or genre"
              className="w-full border-b border-ns-border bg-transparent py-2.5 pl-7 font-ui text-base text-ns-ink transition-colors placeholder:text-ns-ink-muted focus:border-ns-ink focus:outline-none"
            />
          </div>
        )}

        {view === "loading" || isSorting ? (
          <ClubRowsSkeleton />
        ) : view === "rows" ? (
          <div className="space-y-10">
            <ClubSection title="Your clubs" clubs={mine} joined />
            <ClubSection
              title={mine.length > 0 ? "Discover" : undefined}
              clubs={others}
              joined={false}
            />
          </div>
        ) : view === "error" ? (
          <Notice title="The clubs didn’t load" role="alert">
            <p className="mb-6">Check your connection and try again.</p>
            <Button variant="outline" onClick={() => void clubsQuery.refetch()}>
              Try again
            </Button>
          </Notice>
        ) : view === "no-matches" ? (
          <Notice title="No matches">
            <p>No clubs match “{search.trim()}”.</p>
          </Notice>
        ) : (
          <Notice title="No clubs yet">
            <p>
              {user
                ? "Start the first one."
                : "Sign in to start the first one."}
            </p>
          </Notice>
        )}
      </div>

      {isCreating && <CreateBookClub onClose={() => setIsCreating(false)} />}
    </div>
  );
};

export default BookClubs;
