import { matchesSection, sections } from "./sections";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "@novelsync/platform-auth";
import { useAuthContext } from "../../../contexts/AuthContext";
import { useState } from "react";
import {
  Shield,
  HelpCircle,
  BookOpen,
  LogOut,
  X,
  Loader2,
  ChevronRight,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { disconnectWalletIfConnected } from "@/blockchain/disconnectWallet";
import { useTheme } from "@/contexts/ThemeContext";
import { toast } from "sonner";
import { appScrollContainer } from "@/lib/scrollContainer";
import { APP_NAME } from "@/config/seo";
import { prefetchUserStories } from "@/routes/Story/prefetchUserStories";

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

const accountItems = [
  { icon: Shield, label: "Privacy Policy", to: "/privacy-policy" },
  { icon: HelpCircle, label: "Help & Support", to: "/help" },
  { icon: BookOpen, label: "My Shelf", to: "/user-stories" },
  { icon: Settings, label: "Settings", to: "/settings" },
] as const;

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="px-4 pt-2 pb-1 text-xs font-ui font-medium uppercase tracking-wider text-ns-ink-muted">
      {children}
    </p>
  );
}

function navLinkClass(isActive: boolean) {
  return [
    "flex items-center gap-3 px-4 py-3 rounded-ns font-ui transition-colors",
    isActive
      ? "bg-ns-accent-subtle text-ns-accent"
      : "text-ns-ink hover:bg-ns-surface",
  ].join(" ");
}

const MobileMenu = ({ isOpen, onClose }: MobileMenuProps) => {
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) return;

    setIsSigningOut(true);
    try {
      try {
        await disconnectWalletIfConnected();
      } catch (disconnectError) {
        console.warn(
          "Wallet disconnect failed during sign-out:",
          disconnectError,
        );
      }

      await signOut(auth);
      onClose();
      navigate("/sign-in");
      toast.success("Signed out successfully");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to sign out";
      toast.error(message);
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleSignIn = () => {
    navigate("/sign-in");
    onClose();
  };

  return (
    <div
      className={`lg:hidden fixed inset-0 z-50 bg-ns-bg transition-transform duration-300 ease-ns-spring ${
        isOpen ? "translate-x-0" : "translate-x-full"
      }`}
      aria-hidden={!isOpen}
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between p-4 border-b border-ns-border shrink-0">
          <Link
            to="/"
            aria-label={`${APP_NAME} home`}
            className="flex items-center gap-2.5 text-ns-ink no-underline"
            onClick={() => {
              onClose();
              appScrollContainer()?.scrollTo(0, 0);
            }}
          >
            <span
              className="relative flex h-7 w-7 items-center justify-center rounded-full border border-ns-border-strong bg-ns-accent-subtle"
              aria-hidden="true"
            >
              <span className="h-3.5 w-px -rotate-[28deg] bg-ns-accent" />
            </span>
            <span className="font-heading text-xl font-semibold tracking-[-0.02em]">
              {APP_NAME}
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {/* <ThemeToggle /> */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-ns-ink-secondary hover:text-ns-ink hover:bg-ns-surface rounded-ns transition-colors"
              aria-label="Close menu"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        <div className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4">
            {user ? (
              <>
                <Link
                  to={`/profile/${user.uid}`}
                  onClick={onClose}
                  className="flex items-center gap-3 p-4 mb-2 rounded-ns-lg bg-ns-surface border border-ns-border hover:border-ns-border-strong hover:bg-ns-surface-hover transition-colors group"
                >
                  {user.photoURL && user.photoURL.trim() !== "" ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      className="w-12 h-12 rounded-full border-2 border-ns-border object-cover"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-ns-accent flex items-center justify-center shrink-0">
                      <span className="text-white text-lg font-semibold font-ui">
                        {user.username?.[0]?.toUpperCase() || "U"}
                      </span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-base font-semibold font-ui truncate text-ns-ink">
                      @{user.username || "user"}
                    </p>
                    <p className="text-sm text-ns-ink-muted truncate">
                      {user.email}
                    </p>
                    <p className="text-xs text-ns-accent mt-0.5 font-ui group-hover:underline">
                      View profile
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-ns-ink-muted shrink-0" />
                </Link>

                <nav aria-label="Discover" className="mb-4">
                  <SectionLabel>Discover</SectionLabel>
                  <div className="space-y-0.5">
                    {sections.map((item) => {
                      const Icon = item.icon;
                      const isActive = matchesSection(pathname, item.to);
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          className={navLinkClass(isActive)}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <Icon
                            className={`w-5 h-5 shrink-0 ${isActive ? "text-ns-accent" : "text-ns-ink-muted"}`}
                          />
                          <span className="flex-1">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </nav>

                <nav aria-label="Account" className="mb-2">
                  <SectionLabel>Account</SectionLabel>
                  <div className="space-y-0.5">
                    {user.isAdmin && (
                      <Link
                        to="/admin"
                        onClick={onClose}
                        aria-current={
                          pathname.startsWith("/admin") ? "page" : undefined
                        }
                        className={`flex items-center gap-3 px-4 py-3 rounded-ns font-ui font-semibold text-ns-gold transition-colors hover:bg-ns-surface hover:text-ns-gold-bright ${pathname.startsWith("/admin") ? "bg-ns-surface" : ""}`}
                      >
                        <Shield className="h-5 w-5 shrink-0" />
                        <span>Admin</span>
                      </Link>
                    )}
                    {accountItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = matchesSection(pathname, item.to);
                      const prefetch =
                        item.to === "/user-stories"
                          ? () => prefetchUserStories(user?.uid ?? null)
                          : undefined;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          onTouchStart={prefetch}
                          onFocus={prefetch}
                          className={navLinkClass(isActive)}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <Icon
                            className={`w-5 h-5 shrink-0 ${isActive ? "text-ns-accent" : "text-ns-ink-muted"}`}
                          />
                          <span className="flex-1">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </nav>
              </>
            ) : (
              <>
                <div className="space-y-2 mb-6">
                  <Link
                    to="/sign-up"
                    onClick={onClose}
                    className="block w-full rounded-ns bg-ns-ink px-4 py-3 text-center font-ui font-semibold text-ns-bg transition-colors hover:bg-ns-accent hover:text-[var(--ns-bg)]"
                  >
                    Get started
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="w-full rounded-ns border border-ns-border px-4 py-3 font-ui font-semibold text-ns-ink transition-colors hover:border-ns-border-strong hover:bg-ns-surface"
                  >
                    Sign in
                  </button>
                </div>

                <nav aria-label="Discover">
                  <SectionLabel>Discover</SectionLabel>
                  <div className="space-y-0.5">
                    {sections
                      .filter((item) => item.to !== "/guestbook")
                      .map((item) => {
                        const Icon = item.icon;
                        const isActive = matchesSection(pathname, item.to);
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={onClose}
                            className={navLinkClass(isActive)}
                            aria-current={isActive ? "page" : undefined}
                          >
                            <Icon
                              className={`w-5 h-5 shrink-0 ${isActive ? "text-ns-accent" : "text-ns-ink-muted"}`}
                            />
                            <span className="flex-1">{item.label}</span>
                          </Link>
                        );
                      })}
                  </div>
                </nav>
              </>
            )}

            <nav aria-label="Appearance" className="mt-4">
              <SectionLabel>Appearance</SectionLabel>
              <button
                type="button"
                onClick={toggleTheme}
                className={`${navLinkClass(false)} w-full text-left`}
                aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              >
                {theme === "light" ? (
                  <Moon className="w-5 h-5 shrink-0 text-ns-ink-muted" />
                ) : (
                  <Sun className="w-5 h-5 shrink-0 text-ns-ink-muted" />
                )}
                <span className="flex-1">
                  {theme === "light" ? "Dark mode" : "Light mode"}
                </span>
              </button>
            </nav>
          </div>

          {user && (
            <div className="shrink-0 p-4 pt-0 border-t border-ns-border bg-ns-bg">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="flex items-center justify-center gap-3 w-full px-4 py-3 text-ns-destructive hover:bg-ns-destructive/5 rounded-ns transition-colors disabled:opacity-60 disabled:cursor-not-allowed font-ui"
              >
                {isSigningOut ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Signing out...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-5 h-5" />
                    <span>Sign Out</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MobileMenu;
