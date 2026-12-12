import { Link } from "react-router-dom";
import PeekingCat from "./PeekingCat";

const link =
  "text-ns-ink-secondary underline-offset-2 hover:text-ns-accent hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent";

const Footer: React.FC = () => {
  return (
    <div className="relative">
      <PeekingCat />
      <footer className="relative z-10 border-t border-ns-border bg-ns-surface transition-colors duration-200">
        {/* The brand mark sits on the top rule like a seal. Its tint is
            translucent, so a solid surface underneath hides the rule. */}
        <span
          className="absolute left-1/2 top-0 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-ns-border-strong bg-ns-surface bg-[linear-gradient(var(--ns-accent-subtle),var(--ns-accent-subtle))]"
          aria-hidden="true"
        >
          <span className="h-2.5 w-px -rotate-[28deg] bg-ns-accent" />
        </span>
        <nav
          aria-label="Legal"
          className="flex justify-center gap-6 pb-2.5 pt-3.5 font-ui text-xs"
        >
          <Link to="/privacy-policy" className={link}>
            Privacy Policy
          </Link>
          <Link to="/terms-of-use" className={link}>
            Terms of Use
          </Link>
        </nav>
      </footer>
    </div>
  );
};

export default Footer;
