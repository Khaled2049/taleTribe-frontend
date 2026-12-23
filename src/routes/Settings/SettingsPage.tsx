import { lazy, Suspense, type ComponentType } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { SEOHead } from "@/components/seo/SEOHead";
import { useAuthContext } from "@/contexts/AuthContext";
import { Web3Boundary } from "@/contexts/Web3Boundary";
import { cn } from "@/lib/utils";
import { settingsPath, type SettingsSection } from "./paths";

const ProfileSettings = lazy(() => import("./ProfileSettings"));
const AiSection = lazy(() => import("./AiSection"));
const AccountSettings = lazy(() => import("./AccountSettings"));

/** Wallet hooks need wagmi, so only the section that uses them pays for it. */
const AccountSection = () => (
  <Web3Boundary>
    <AccountSettings />
  </Web3Boundary>
);

const SECTIONS: {
  id: SettingsSection;
  label: string;
  hint: string;
  Component: ComponentType;
}[] = [
  {
    id: "profile",
    label: "Profile",
    hint: "What readers see on your page",
    Component: ProfileSettings,
  },
  {
    id: "ai",
    label: "AI",
    hint: "Writing help and your own key",
    Component: AiSection,
  },
  {
    id: "account",
    label: "Account",
    hint: "Appearance, tokens and wallet",
    Component: AccountSection,
  },
];

const SectionFallback = () => (
  <div className="space-y-4" aria-hidden="true">
    <div className="h-6 w-40 animate-pulse rounded-ns bg-ns-surface" />
    <div className="h-48 animate-pulse rounded-ns bg-ns-surface" />
  </div>
);

const SettingsPage = () => {
  const { section } = useParams<{ section?: string }>();
  const { user } = useAuthContext();
  const active = SECTIONS.find((item) => item.id === section);

  if (!active) return <Navigate to={settingsPath()} replace />;

  const { Component } = active;

  return (
    <div className="min-h-screen bg-ns-bg">
      <SEOHead title={`${active.label} settings`} noindex />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ns-border pb-6">
          <h1 className="font-heading text-4xl font-light text-ns-ink">
            Settings
          </h1>
          {user && (
            <Link
              to={`/profile/${user.uid}`}
              className="inline-flex items-center gap-1 font-ui text-sm text-ns-ink-secondary transition-colors hover:text-ns-accent"
            >
              View your profile
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </header>

        <div className="mt-8 grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
          <nav aria-label="Settings sections">
            <ul className="-mx-1 flex gap-1 overflow-x-auto md:mx-0 md:flex-col">
              {SECTIONS.map((item) => (
                <li key={item.id} className="shrink-0">
                  <NavLink
                    to={settingsPath(item.id)}
                    className={({ isActive }) =>
                      cn(
                        "block rounded-ns px-3 py-2 font-ui transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ns-ring)]",
                        isActive
                          ? "bg-ns-surface text-ns-ink"
                          : "text-ns-ink-secondary hover:bg-ns-surface hover:text-ns-ink",
                      )
                    }
                  >
                    <span className="block text-sm font-semibold">
                      {item.label}
                    </span>
                    <span className="hidden text-xs text-ns-ink-muted md:block">
                      {item.hint}
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="min-w-0 divide-y divide-ns-border animate-ns-fade-in">
            <Suspense fallback={<SectionFallback />}>
              <Component />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
