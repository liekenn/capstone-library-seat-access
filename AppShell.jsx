import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { ProtoBar } from './ProtoBar.jsx';
import { Header } from './Header.jsx';
import { SessionBanner } from './SessionBanner.jsx';
import { Footer } from './Footer.jsx';
import { Toasts } from './Toasts.jsx';
import { PageSkeleton } from './PageSkeleton.jsx';
import { ScrollToTop } from './ScrollToTop.jsx';

export function AppShell() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <ScrollToTop />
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
