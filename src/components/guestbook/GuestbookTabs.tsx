import React, { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";

type GuestbookTab = "wall" | "people" | "settings";

interface GuestbookTabsProps {
  active: GuestbookTab;
  /** "{n} entries", shown right-aligned. */
  trailingCount?: number;
  /** Right-aligned control, such as a settings link. */
  action?: ReactNode;
  /**
   * The owner's username on someone else's guestbook. It shows as the active
   * tab in teal, so red always marks your own guestbook and teal someone else's.
   */
  visiting?: string;
}

const tabClass = (isActive: boolean) => `
  relative px-1 pb-2 font-ui text-sm font-medium no-underline
  transition-colors duration-150
  ${isActive ? "text-ns-ink" : "text-ns-ink-secondary hover:text-ns-ink"}
`;

const Underline = ({ teal = false }: { teal?: boolean }) => (
  <span
    className={`absolute -bottom-px inset-x-0 h-0.5 rounded-full ${
      teal ? "bg-ns-teal" : "bg-ns-accent"
    }`}
  />
);

const GuestbookTabs: React.FC<GuestbookTabsProps> = ({
  active,
  trailingCount,
  action,
  visiting,
}) => {
  const { user } = useAuthContext();
  const wallActive = active === "wall" && !visiting;

  return (
    <nav
      aria-label="Guestbook"
      className="flex items-center gap-6 border-b border-ns-border mb-8"
    >
      {user && (
        <Link
          to="/guestbook"
          aria-current={wallActive ? "page" : undefined}
          className={tabClass(wallActive)}
        >
          Wall
          {wallActive && <Underline />}
        </Link>
      )}

      <Link
        to="/guestbook/people"
        aria-current={active === "people" ? "page" : undefined}
        className={tabClass(active === "people")}
      >
        People
        {active === "people" && <Underline />}
      </Link>

      {visiting && (
        <span
          aria-current="page"
          className={tabClass(true) + " min-w-0 truncate"}
        >
          @{visiting}
          <Underline teal />
        </span>
      )}

      {trailingCount !== undefined && (
        <span className="ml-auto font-ui text-[13px] text-ns-ink-muted pb-2">
          {trailingCount} {trailingCount === 1 ? "entry" : "entries"}
        </span>
      )}

      {action && <div className="ml-auto pb-1.5">{action}</div>}
    </nav>
  );
};

export default GuestbookTabs;
