import { Link, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { tourAnchor } from "@/lib/tour/anchors";
import { matchesSection, sections } from "./sections";

interface NavLinksProps {
  className?: string;
  onLinkClick?: () => void;
}

const NavLinks = ({ className = "", onLinkClick }: NavLinksProps) => {
  const location = useLocation();

  const { user } = useAuthContext();

  return (
    <>
      {sections.map((link) => {
        if (link.to === "/guestbook" && !user) return null;
        const active = matchesSection(location.pathname, link.to);
        return (
          <Link
            key={link.to}
            to={link.to}
            onClick={onLinkClick}
            onMouseEnter={link.prefetch}
            onFocus={link.prefetch}
            onTouchStart={link.prefetch}
            aria-current={active ? "page" : undefined}
            {...(link.tour && tourAnchor(link.tour))}
            className={`
              relative inline-flex items-center gap-1.5 font-ui text-sm font-medium no-underline whitespace-nowrap
              transition-colors duration-200
              ${active ? "text-ns-accent" : "text-ns-ink-secondary hover:text-ns-accent"}
              ${className}
            `}
          >
            {link.label}
            {active && (
              <span className="absolute -bottom-1.5 inset-x-0 h-0.5 rounded-full bg-ns-accent" />
            )}
          </Link>
        );
      })}
    </>
  );
};

export default NavLinks;
