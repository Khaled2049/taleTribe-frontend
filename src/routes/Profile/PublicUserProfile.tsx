import { ReviewList } from "@/components/reviews/Reviews";
import React from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  BookMarked,
  Briefcase,
  Calendar,
  MapPin,
  Pencil,
  Settings,
  User,
  UserX,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { usePublicProfile } from "@/hooks/queries/useUserQueries";
import { SEOHead } from "@/components/seo/SEOHead";
import { APP_NAME } from "@/config/seo";
import { useAuthorStories } from "@/hooks/queries/publishedStories";
import { profilePath, storyPath } from "@/lib/seoPaths";
import FollowButton from "@/components/common/FollowButton";
import { settingsPath } from "@/routes/Settings/paths";

const formatMemberSince = (isoDate?: string): string | null => {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

const PublicUserProfile: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user, loading: authLoading } = useAuthContext();
  const isSelf = !!user && user.uid === userId;

  const { data: profile, isLoading: profileLoading } = usePublicProfile(userId);
  const { data: authorStories = [] } = useAuthorStories(
    userId,
    !!profile?.isWriter,
  );

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-ns-bg">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ns-accent"></div>
      </div>
    );
  }

  if (profileLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-ns-bg">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-ns-accent"></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-ns-bg flex items-center justify-center px-4">
        <SEOHead title="Profile not found" noindex />
        <div className="text-center">
          <UserX className="w-10 h-10 mx-auto mb-4 text-ns-ink-muted opacity-40" />
          <h1 className="font-heading text-xl text-ns-ink mb-2">
            This profile doesn't exist
          </h1>
          <p className="font-body text-sm text-ns-ink-secondary mb-6">
            The member you're looking for may have changed their account.
          </p>
          <Link
            to="/stories"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-ns border border-ns-border font-ui text-xs text-ns-ink-secondary hover:bg-ns-surface hover:text-ns-ink transition-all duration-150"
          >
            Browse stories
          </Link>
        </div>
      </div>
    );
  }

  // Public identity is the @username. For the owner, prefer the live auth value
  // so username edits reflect instantly (the mirrored public doc may lag).
  const username = (isSelf && user?.username) || profile.username;
  // Prefer the live auth value for the owner so a fresh upload shows instantly.
  const photoURL = (isSelf && user?.photoURL) || profile.photoURL;
  const firstName = (isSelf && user?.firstName) || profile.firstName;
  const lastName = (isSelf && user?.lastName) || profile.lastName;
  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const bio = (isSelf && user?.bio) || profile.bio;
  const occupation = (isSelf && user?.occupation) || profile.occupation;
  const location = (isSelf && user?.location) || profile.location;
  const writingInterests =
    (isSelf && user?.writingInterests) || profile.writingInterests;
  const memberSince = formatMemberSince(profile.createdAt);
  // The owner sees the page as visitors do; edits happen in settings.
  const metaItems = [
    occupation ? { icon: Briefcase, label: occupation } : null,
    location ? { icon: MapPin, label: location } : null,
    memberSince
      ? { icon: Calendar, label: `Member since ${memberSince}` }
      : null,
  ].filter(Boolean) as { icon: React.ElementType; label: string }[];

  return (
    <div className="min-h-screen bg-ns-bg">
      {/* Indexed only for members who have published: a reader's profile has
          nothing on it a search result should lead to. */}
      <SEOHead
        title={`${fullName ? `${fullName} (@${username})` : `@${username}`} — Stories`}
        description={bio || `Read stories by @${username} on ${APP_NAME}.`}
        image={photoURL || undefined}
        url={userId ? profilePath(userId) : undefined}
        type="profile"
        noindex={!profile.isWriter}
      />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="relative animate-ns-fade-in overflow-hidden border-b border-ns-border pb-10 sm:pb-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full bg-ns-accent-subtle blur-3xl"
          />

          <div className="relative grid gap-7 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center sm:gap-9">
            <div>
              <div className="relative mx-auto h-28 w-28 sm:mx-0 sm:h-32 sm:w-32">
                <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-ns-border bg-ns-surface shadow-ns-sm">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt={username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-11 w-11 text-ns-ink-muted" />
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0 text-center sm:text-left">
              <p className="font-ui text-[10px] font-semibold uppercase tracking-[0.2em] text-ns-accent">
                {isSelf ? "Your public profile" : "TheTaleTribe writer"}
              </p>
              <h1 className="mt-3 break-words font-heading text-[2.7rem] font-light leading-[0.95] text-ns-ink sm:text-6xl">
                <span className="text-ns-ink-muted">@</span>
                {username}
              </h1>
              {fullName && (
                <p className="mt-3 font-body text-lg text-ns-ink-secondary">
                  {fullName}
                </p>
              )}

              {metaItems.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 sm:justify-start">
                  {metaItems.map(({ icon: Icon, label }) => (
                    <span
                      key={label}
                      className="inline-flex items-center gap-1.5 font-ui text-xs text-ns-ink-secondary"
                    >
                      <Icon className="h-3.5 w-3.5 text-ns-ink-muted" />
                      {label}
                    </span>
                  ))}
                </div>
              )}

              {isSelf && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
                  <Link
                    to={settingsPath("profile")}
                    className="inline-flex items-center gap-2 rounded-full border border-ns-border-strong px-4 py-2 font-ui text-[13px] font-semibold text-ns-ink no-underline transition-colors hover:border-ns-accent hover:text-ns-accent"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit profile
                  </Link>
                  <Link
                    to={settingsPath()}
                    className="inline-flex items-center gap-2 px-2 py-2 font-ui text-[13px] text-ns-ink-secondary no-underline transition-colors hover:text-ns-accent"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings
                  </Link>
                </div>
              )}

              {!isSelf && userId && (
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
                  <FollowButton targetId={userId} />
                  <Link
                    to={`/guestbook/${userId}`}
                    className="group inline-flex items-center gap-2 border-b border-ns-border py-2 font-ui text-[13px] font-medium text-ns-ink no-underline transition-colors hover:border-ns-accent hover:text-ns-accent"
                  >
                    <BookMarked className="h-3.5 w-3.5 text-ns-ink-muted" />
                    {`Sign @${username}'s guestbook`}
                    <ArrowRight className="h-3.5 w-3.5 text-ns-ink-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {(bio || writingInterests) && (
            <div className="mt-9 max-w-2xl border-t border-ns-border pt-7">
              {bio && (
                <p className="font-body text-[17px] leading-relaxed text-ns-ink-secondary">
                  {bio}
                </p>
              )}
              {writingInterests && (
                <p className="mt-4 font-ui text-xs leading-relaxed text-ns-ink-muted">
                  <span className="mr-2 font-semibold uppercase tracking-[0.12em] text-ns-accent">
                    Writes about
                  </span>
                  {writingInterests}
                </p>
              )}
            </div>
          )}
        </header>

        {authorStories.length > 0 && (
          <section className="mt-10" aria-labelledby="published-stories">
            <h2
              id="published-stories"
              className="font-ui text-[10px] font-semibold uppercase tracking-[0.2em] text-ns-accent"
            >
              Published stories
            </h2>
            <ul className="mt-4 divide-y divide-ns-border border-t border-ns-border">
              {authorStories.map((story) => (
                <li key={story.id} className="py-4">
                  <Link
                    to={storyPath(story.id, story.title)}
                    className="font-heading text-2xl text-ns-ink no-underline transition-colors hover:text-ns-accent"
                  >
                    {story.title}
                  </Link>
                  {story.description && (
                    <p className="mt-1 line-clamp-2 font-body text-[15px] leading-relaxed text-ns-ink-secondary">
                      {story.description}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {userId && <ReviewList reviewer={userId} />}
      </div>
    </div>
  );
};

export default PublicUserProfile;
