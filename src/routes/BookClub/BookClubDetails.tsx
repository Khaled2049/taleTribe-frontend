import { lazy, Suspense, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useAuthIdentity } from "@novelsync/platform-auth";
import { BookPickerDialog } from "@/components/common/BookPicker";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { SEOHead } from "@/components/seo/SEOHead";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAbsoluteUrl, APP_NAME } from "@/config/seo";
import { useAuthContext } from "@/contexts/AuthContext";
import { queryKeys } from "@/hooks/queries/queryKeys";
import {
  useBookClub,
  useBookClubCache,
  useBookClubListCache,
  useClubProgress,
} from "@/hooks/queries/useBookClubQueries";
import { useProfileNames } from "@/hooks/queries/useUserQueries";
import { withMember } from "@/lib/bookClubDetail";
import {
  CLUB_CAPACITY,
  withMemberCountChange,
  withoutClub,
} from "@/lib/bookClubList";
import { hasBook } from "@/utils/bookMapping";
import { bookClubRepo } from "./bookClubRepo";
import ClubSettingsDialog from "./components/ClubSettingsDialog";
import DiscussionSection from "./components/DiscussionSection";
import NowReading from "./components/NowReading";
import PastVotes from "./components/PastVotes";
import PollDialog from "./components/PollDialog";
import ScheduleDialog from "./components/ScheduleDialog";
import ScheduleSection from "./components/ScheduleSection";
import SetupChecklist, { type SetupStep } from "./components/SetupChecklist";
import VoteSection from "./components/VoteSection";

// Chat is the only part of this page that needs the Firestore SDK, so it
// loads when its tab is opened.
const BookClubChat = lazy(() => import("./BookClubChat"));

type OpenDialog = SetupStep | "members" | "poll" | "leave" | "delete" | null;

// Important modifiers because tailwind-merge does not know the ns-* classes
// these override.
const tabClass =
  "-mb-px !rounded-none border-b-2 border-transparent px-0 pb-2.5 text-ns-ink-secondary data-[state=active]:border-ns-accent data-[state=active]:!bg-transparent data-[state=active]:!shadow-none";

const PageMessage = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-5 text-center">
    {children}
  </div>
);

const BookClubDetails = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // RequireAuth lets this render on the Firebase identity alone, so `uid` is
  // set from the first render and `user` — the hydrated profile — follows.
  // Only chat needs the profile.
  const { uid } = useAuthIdentity();
  const { user } = useAuthContext();
  const { data: club, isPending, isError, refetch } = useBookClub(id);
  const updateClubCache = useBookClubCache(id ?? "");
  const patchClubs = useBookClubListCache();

  const isMember = !!uid && !!club?.members.includes(uid);
  const isCreator = !!uid && club?.creatorId === uid;
  const { data: progress } = useClubProgress(id, isMember);
  const names = useProfileNames(club?.members ?? []);

  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const [isJoining, setIsJoining] = useState(false);
  const closeDialog = () => setOpenDialog(null);

  if (isPending)
    return (
      <PageMessage>
        <div
          role="status"
          aria-label="Loading club"
          className="h-8 w-8 animate-spin rounded-full border-2 border-ns-accent border-t-transparent"
        />
      </PageMessage>
    );

  if (!club)
    return (
      <PageMessage>
        <h1 className="font-heading text-3xl text-ns-ink">
          {isError ? "The club didn’t load" : "Club not found"}
        </h1>
        {isError ? (
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        ) : (
          <Link
            to="/book-clubs"
            className="font-ui text-sm text-ns-accent hover:underline"
          >
            See all book clubs
          </Link>
        )}
      </PageMessage>
    );

  const memberCount = club.members.length;
  const isFull = memberCount >= CLUB_CAPACITY;
  const threadCount = club.discussionPrompts?.length ?? 0;
  const currentChapter =
    progress?.find((p) => p.userId === uid)?.currentChapter ?? 0;

  const setMembership = async (joined: boolean) => {
    if (!uid) return;
    if (joined) await bookClubRepo.joinBookClub(club.id, uid);
    else await bookClubRepo.leaveBookClub(club.id, uid);
    await updateClubCache((cached) => withMember(cached, uid, joined));
    await patchClubs(
      club.id,
      (clubs) => withMemberCountChange(clubs, club.id, joined ? 1 : -1),
      joined,
    );
    // Progress is members-only: refetching it after leaving would be refused.
    const progressKey = queryKeys.bookClubs.progress(club.id);
    if (joined) void queryClient.invalidateQueries({ queryKey: progressKey });
    else queryClient.removeQueries({ queryKey: progressKey });
  };

  const handleJoin = async () => {
    setIsJoining(true);
    try {
      await setMembership(true);
    } catch (error) {
      console.error("Failed to join club:", error);
      toast.error("We couldn't add you to the club. Please try again.");
      // The club may have filled up since this page loaded.
      void refetch();
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeave = async () => {
    try {
      await setMembership(false);
    } catch (error) {
      console.error("Failed to leave club:", error);
      toast.error("We couldn't remove you from the club. Please try again.");
      return false;
    }
  };

  const handleDelete = async () => {
    try {
      await bookClubRepo.deleteBookClub(club.id);
    } catch (error) {
      console.error("Failed to delete club:", error);
      toast.error("We couldn't delete the club. Please try again.");
      return false;
    }
    // Navigates first: patching the caches refetches a club still on screen,
    // and this one is gone.
    navigate("/book-clubs", { replace: true });
    await patchClubs(club.id, (clubs) => withoutClub(clubs, club.id), false);
  };

  return (
    <>
      <SEOHead
        title={`${club.name} Book Club`}
        description={club.description}
        keywords={[club.category, "book club", "reading group"]}
        image={club.image}
        url={`/book-clubs/${club.id}`}
        type="website"
        canonical={`/book-clubs/${club.id}`}
        // Members only: a crawler is sent to sign in and never sees this.
        noindex
        structuredData={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: club.name,
          description: club.description,
          image: club.image
            ? getAbsoluteUrl(club.image)
            : getAbsoluteUrl("/book.svg"),
          url: getAbsoluteUrl(`/book-clubs/${club.id}`),
          memberOf: { "@type": "Organization", name: APP_NAME },
        }}
      />

      <div className="mx-auto max-w-3xl space-y-10 px-5 pb-24 pt-8 text-ns-ink sm:px-8 md:pt-10">
        <header>
          <Link
            to="/book-clubs"
            className="mb-6 inline-flex items-center gap-1.5 font-ui text-sm text-ns-ink-muted transition-colors hover:text-ns-ink"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Book clubs
          </Link>

          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 break-words font-heading text-4xl leading-tight sm:text-5xl">
              {club.name}
            </h1>
            {isMember ? (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Club options"
                    className="mt-1 shrink-0"
                  >
                    <MoreHorizontal size={18} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isCreator ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setOpenDialog("settings")}
                      >
                        Edit details and meetup
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setOpenDialog("book")}>
                        Change book
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setOpenDialog("pace")}>
                        Set reading pace
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setOpenDialog("poll")}>
                        Vote on the next book
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => setOpenDialog("delete")}
                        className="text-ns-destructive"
                      >
                        Delete club
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem onSelect={() => setOpenDialog("leave")}>
                      Leave club
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                onClick={handleJoin}
                disabled={isJoining || isFull}
                className="mt-1 shrink-0"
              >
                {isFull ? "Club is full" : isJoining ? "Joining…" : "Join club"}
              </Button>
            )}
          </div>

          {club.description && (
            <p className="mt-3 max-w-2xl whitespace-pre-wrap font-body text-lg leading-relaxed text-ns-ink-secondary">
              {club.description}
            </p>
          )}
          <p className="mt-3 font-ui text-sm text-ns-ink-muted">
            {club.category && `${club.category}, `}
            <button
              type="button"
              onClick={() => setOpenDialog("members")}
              className="underline-offset-4 hover:text-ns-ink hover:underline"
            >
              {memberCount} {memberCount === 1 ? "member" : "members"}
            </button>
          </p>
        </header>

        {isCreator && <SetupChecklist club={club} onStep={setOpenDialog} />}

        <NowReading
          club={club}
          memberUid={isMember ? uid : null}
          progress={progress}
        />

        {isMember ? (
          <>
            <VoteSection club={club} isCreator={isCreator} />

            <Tabs defaultValue="discussion">
              <TabsList className="flex h-auto w-full justify-start gap-6 !rounded-none border-b border-ns-border !bg-transparent p-0">
                <TabsTrigger value="discussion" className={tabClass}>
                  Discussion
                </TabsTrigger>
                <TabsTrigger value="schedule" className={tabClass}>
                  Schedule
                </TabsTrigger>
                <TabsTrigger value="chat" className={tabClass}>
                  Chat
                </TabsTrigger>
              </TabsList>

              {/* Stays mounted so a half-written reply survives a tab change. */}
              <TabsContent
                value="discussion"
                forceMount
                className="mt-6 data-[state=inactive]:hidden"
              >
                <DiscussionSection
                  club={club}
                  isCreator={isCreator}
                  userCurrentChapter={currentChapter}
                  isCreatingPrompt={openDialog === "thread"}
                  onCreatingPromptChange={(open) =>
                    setOpenDialog(open ? "thread" : null)
                  }
                />
              </TabsContent>

              <TabsContent value="schedule" className="mt-6 space-y-10">
                <ScheduleSection
                  club={club}
                  uid={uid}
                  isCreator={isCreator}
                  progress={progress ?? []}
                  nameOf={(userId) => names.get(userId)}
                  onEdit={() => setOpenDialog("pace")}
                />
                <PastVotes polls={club.polls ?? []} />
              </TabsContent>

              <TabsContent value="chat" className="mt-6">
                {user && (
                  <Suspense
                    fallback={
                      <div
                        role="status"
                        aria-label="Loading chat"
                        className="h-96 animate-pulse rounded-ns-lg border border-ns-border"
                      />
                    }
                  >
                    <BookClubChat
                      clubId={club.id}
                      user={user}
                      userCurrentChapter={currentChapter}
                    />
                  </Suspense>
                )}
              </TabsContent>
            </Tabs>
          </>
        ) : (
          <p className="border-t border-ns-border pt-6 font-ui text-sm text-ns-ink-secondary">
            {isFull
              ? `This club has reached its limit of ${CLUB_CAPACITY} members.`
              : threadCount > 0
                ? `Join to take part in ${threadCount} ${threadCount === 1 ? "discussion" : "discussions"}, follow the schedule and chat.`
                : "Join to follow the schedule, discuss the book and chat."}
          </p>
        )}
      </div>

      <Dialog
        open={openDialog === "members"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-ns-ink">
              Members
            </DialogTitle>
          </DialogHeader>
          <ul className="max-h-80 divide-y divide-ns-border overflow-y-auto font-ui text-sm">
            {club.members.map((memberId) => (
              <li
                key={memberId}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <span className="truncate text-ns-ink">
                  {names.get(memberId) || "Unknown User"}
                </span>
                {memberId === club.creatorId && (
                  <span className="shrink-0 text-ns-ink-muted">Founder</span>
                )}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <BookPickerDialog
        open={openDialog === "book"}
        onOpenChange={(open) => !open && closeDialog()}
        title={
          hasBook(club.bookOfTheMonth)
            ? "Change the club's book"
            : "Choose the club's book"
        }
        onConfirm={async (book) => {
          await updateClubCache(
            await bookClubRepo.updateBookOfTheMonth(club.id, book),
          );
        }}
      />
      {openDialog === "settings" && (
        <ClubSettingsDialog club={club} onClose={closeDialog} />
      )}
      {openDialog === "pace" && (
        <ScheduleDialog club={club} onClose={closeDialog} />
      )}
      {openDialog === "poll" && (
        <PollDialog clubId={club.id} onClose={closeDialog} />
      )}
      <ConfirmDialog
        open={openDialog === "leave"}
        onOpenChange={(open) => !open && closeDialog()}
        title="Leave this club?"
        description={`You'll stop seeing “${club.name}” in your clubs. You can join again if there's room.`}
        confirmLabel="Leave club"
        onConfirm={handleLeave}
      />
      <ConfirmDialog
        open={openDialog === "delete"}
        onOpenChange={(open) => !open && closeDialog()}
        title="Delete this club?"
        description={`“${club.name}” and its discussions will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete club"
        cancelLabel="Keep club"
        variant="danger"
        onConfirm={handleDelete}
      />
    </>
  );
};

export default BookClubDetails;
