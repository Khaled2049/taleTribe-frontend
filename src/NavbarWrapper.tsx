import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import { useAuthContext } from "./contexts/AuthContext";
import { TourHost } from "./components/tour/TourHost";
import { tourEnabled } from "./lib/tour/flag";

export const NavbarWrapper = () => {
  const location = useLocation();
  const { user } = useAuthContext();
  const isEditorPage = location.pathname.startsWith("/create");
  const isReaderPage = location.pathname.startsWith("/story");
  // The chapter reader has its own top bar in place of the site navbar.
  const isChapterReader = /^\/story\/[^/]+\/read(\/|$)/.test(location.pathname);
  const isPublicHome = location.pathname === "/" && !user;
  const isAuthPage =
    location.pathname.startsWith("/sign-in") ||
    location.pathname.startsWith("/sign-up") ||
    location.pathname.startsWith("/forgot-password");

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-ns-bg">
      {/* Editor is a focused, full-height workspace — hide the navbar there and
          let users navigate away with the browser back button. */}
      {!isEditorPage && !isChapterReader && <Navbar />}

      <main
        data-app-scroll
        className={`w-full min-h-0 flex-1 bg-ns-bg ${
          isEditorPage || isAuthPage ? "overflow-hidden" : "overflow-y-auto"
        }`}
      >
        <Outlet />
      </main>

      {!isEditorPage && !isReaderPage && !isPublicHome && <Footer />}

      {tourEnabled && <TourHost />}
    </div>
  );
};
