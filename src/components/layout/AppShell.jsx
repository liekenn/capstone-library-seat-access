import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { ProtoBar } from './ProtoBar.jsx';
import { Header } from './Header.jsx';
import { SessionBanner } from './SessionBanner.jsx';
import { Footer } from './Footer.jsx';
import { Toasts } from './Toasts.jsx';
import { PageSkeleton } from './PageSkeleton.jsx';
import { ScrollToTop } from './ScrollToTop.jsx';
import { VisualRouteTheme } from './VisualRouteTheme.jsx';

export function AppShell() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <ScrollToTop />
        <VisualRouteTheme />
      <ProtoBar />
      <Header />
      <SessionBanner />
      <main id="main" tabIndex={-1}>
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <Toasts />
    </>
  );
}
