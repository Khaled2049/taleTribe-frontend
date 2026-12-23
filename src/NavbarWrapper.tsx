import { useEffect, useState } from "react";
import { sections } from "./components/layout/navbar/sections";
import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import { TourHost } from "./components/tour/TourHost";
import { tourEnabled } from "./lib/tour/flag";

export const NavbarWrapper = () => {
  const location = useLocation();
  const { pathname } = location;
  const [previousPath, setPreviousPath] = useState(pathname);
  const [showLoader, setShowLoader] = useState(false);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setShowLoader(sections.some(({ to }) => to === pathname));
  }

  // Keep feedback visible on warm-cache switches while the next page mounts.
  useEffect(() => {
    if (!showLoader) return;
    const timer = window.setTimeout(() => setShowLoader(false), 200);
    return () => window.clearTimeout(timer);
  }, [pathname, showLoader]);

  const isEditorPage = location.pathname.startsWith("/create");
  const isReaderPage = location.pathname.startsWith("/story");
  // The chapter reader has its own top bar in place of the site navbar.
  const isChapterReader = /^\/story\/[^/]+\/read(\/|$)/.test(location.pathname);
  const isPublicHome = location.pathname === "/";
  const isAuthPage =
    location.pathname.startsWith("/sign-in") ||
    location.pathname.startsWith("/sign-up") ||
    location.pathname.startsWith("/forgot-password");

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-ns-bg">
      {/* Editor is a focused, full-height workspace — hide the navbar there and
          let users navigate away with the browser back button. */}
      {!isEditorPage && !isChapterReader && <Navbar />}

      {showLoader && (
        <div role="status" className="flex flex-1 items-center justify-center">
          <span
            aria-hidden="true"
            className="h-10 w-10 rounded-full border-2 border-ns-border border-t-ns-accent motion-safe:animate-spin"
          />
          <span className="sr-only">Loading page</span>
        </div>
      )}

      <main
        hidden={showLoader}
        data-app-scroll
        className={`w-full min-h-0 flex-1 bg-ns-bg ${
          isEditorPage || isAuthPage ? "overflow-hidden" : "overflow-y-auto"
        }`}
      >
        <Outlet />
      </main>

      {!isEditorPage && !isReaderPage && !isPublicHome && !showLoader && (
        <Footer />
      )}

      {tourEnabled && <TourHost />}
    </div>
  );
};
