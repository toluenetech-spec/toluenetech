import React, { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { DataProvider } from './context/DataContext';
import { AuthProvider } from './context/AuthContext';
import { ClientAuthProvider } from './context/ClientAuthContext';
import { ClientDataProvider } from './context/ClientDataContext';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import PageLoader from './components/PageLoader';
import ToleshWidget from './components/ToleshWidget';

// Code-split every non-home route to shrink the initial JS bundle.
// Admin/Portal/AILab pull heavy deps (recharts, markdown, large icon sets);
// marketing subpages are small individually but add 200+ KB of unused JS on
// first paint when bundled together.
const About = lazy(() => import('./pages/About'));
const Services = lazy(() => import('./pages/Services'));
const ServiceDetail = lazy(() => import('./pages/ServiceDetail'));
const Solutions = lazy(() => import('./pages/Solutions'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Process = lazy(() => import('./pages/Process'));
const Technology = lazy(() => import('./pages/Technology'));
const Pricing = lazy(() => import('./pages/Pricing'));
const Testimonials = lazy(() => import('./pages/Testimonials'));
const FAQ = lazy(() => import('./pages/FAQ'));
const Products = lazy(() => import('./pages/Products'));
const Labs = lazy(() => import('./pages/Labs'));
const Insights = lazy(() => import('./pages/Insights'));
const InsightDetail = lazy(() => import('./pages/InsightDetail'));
const Downloads = lazy(() => import('./pages/Downloads'));
const Contact = lazy(() => import('./pages/Contact'));
const StartProject = lazy(() => import('./pages/StartProject'));
const Estimate = lazy(() => import('./pages/Estimate'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const Admin = lazy(() => import('./pages/Admin'));
const AILab = lazy(() => import('./pages/AILab'));
const PortalLogin = lazy(() => import('./pages/portal/Login').then(m => ({ default: m.default })));
const Portal = lazy(() => import('./pages/portal/Portal').then(m => ({ default: m.default })));

function Chunk({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div style={{ minHeight: 320, display: 'grid', placeItems: 'center' }}><PageLoader/></div>}>{children}</Suspense>;
}

const PortalLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ClientDataProvider>
    {children}
    <ToleshWidget mode="client" />
  </ClientDataProvider>
);

const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
  >
    {children}
  </motion.div>
);

const IntroLoader: React.FC = () => {
  const [done, setDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDone(true), 1200);
    return () => clearTimeout(t);
  }, []);
  return <AnimatePresence>{!done && <PageLoader />}</AnimatePresence>;
};

// Public + portal routes use the standard nested <Routes>. Admin uses a
// splat ("*") route because the admin shell owns its own internal <Routes>
// with absolute /admin/... paths — nesting those under a parent "/admin/*"
// without consuming the "/admin" prefix in the child would otherwise produce
// a mismatch/redirect loop on every navigation. The splat ensures the
// parent router hands the full pathname to Admin unchanged.
const SiteRoutes: React.FC = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const isPortal = location.pathname.startsWith('/portal');
  return (
    <>
      {/* Wrap routes in a keyed fragment so AnimatePresence sees the
          transition between public and admin (we don't animate inner route
          changes — that caused white-flash flickers on login). */}
      <AnimatePresence>
        <React.Fragment key={location.pathname.startsWith('/admin') ? 'admin' : 'site'}>
          <Routes location={location}>
          <Route path="/" element={<Layout><PageTransition><Home /></PageTransition></Layout>} />
          <Route path="/about" element={<Layout><PageTransition><Chunk><About /></Chunk></PageTransition></Layout>} />
          <Route path="/process" element={<Layout><PageTransition><Chunk><Process /></Chunk></PageTransition></Layout>} />
          <Route path="/technology" element={<Layout><PageTransition><Chunk><Technology /></Chunk></PageTransition></Layout>} />
          <Route path="/services" element={<Layout><PageTransition><Chunk><Services /></Chunk></PageTransition></Layout>} />
          <Route path="/services/:slug" element={<Layout><PageTransition><Chunk><ServiceDetail /></Chunk></PageTransition></Layout>} />
          <Route path="/solutions" element={<Layout><PageTransition><Chunk><Solutions /></Chunk></PageTransition></Layout>} />
          <Route path="/portfolio" element={<Layout><PageTransition><Chunk><Portfolio /></Chunk></PageTransition></Layout>} />
          <Route path="/project/:id" element={<Layout><PageTransition><Chunk><ProjectDetail /></Chunk></PageTransition></Layout>} />
          <Route path="/products" element={<Layout><PageTransition><Chunk><Products /></Chunk></PageTransition></Layout>} />
          <Route path="/labs" element={<Layout><PageTransition><Chunk><Labs /></Chunk></PageTransition></Layout>} />
          <Route path="/ai-lab" element={<Layout><PageTransition><Chunk><AILab /></Chunk></PageTransition></Layout>} />
          <Route path="/testimonials" element={<Layout><PageTransition><Chunk><Testimonials /></Chunk></PageTransition></Layout>} />
          <Route path="/pricing" element={<Layout><PageTransition><Chunk><Pricing /></Chunk></PageTransition></Layout>} />
          <Route path="/faq" element={<Layout><PageTransition><Chunk><FAQ /></Chunk></PageTransition></Layout>} />
          <Route path="/insights" element={<Layout><PageTransition><Chunk><Insights /></Chunk></PageTransition></Layout>} />
          <Route path="/insights/:slug" element={<Layout><PageTransition><Chunk><InsightDetail /></Chunk></PageTransition></Layout>} />
          <Route path="/estimate" element={<Layout><PageTransition><Chunk><Estimate /></Chunk></PageTransition></Layout>} />
          <Route path="/start-project" element={<Layout><PageTransition><Chunk><StartProject /></Chunk></PageTransition></Layout>} />
          <Route path="/downloads" element={<Layout><PageTransition><Chunk><Downloads /></Chunk></PageTransition></Layout>} />
          <Route path="/contact" element={<Layout><PageTransition><Chunk><Contact /></Chunk></PageTransition></Layout>} />
          <Route path="/privacy" element={<Layout><PageTransition><Chunk><Privacy /></Chunk></PageTransition></Layout>} />
          <Route path="/terms" element={<Layout><PageTransition><Chunk><Terms /></Chunk></PageTransition></Layout>} />

          {/* Admin (catch-all splat so inner routes see full /admin/... paths) */}
          <Route path="/admin/*" element={<Chunk><Admin /></Chunk>} />

          {/* Client Portal */}
          <Route path="/portal" element={<Chunk><PortalLayout><PortalLogin /></PortalLayout></Chunk>} />
          <Route path="/portal/dashboard" element={<Chunk><PortalLayout><Portal /></PortalLayout></Chunk>} />

          <Route path="*" element={<Layout><PageTransition><NotFound /></PageTransition></Layout>} />
          </Routes>
        </React.Fragment>
      </AnimatePresence>
      {!isAdmin && !isPortal && <ToleshWidget mode="public" />}
    </>
  );
};

const App: React.FC = () => (
  <ErrorBoundary>
    <ThemeProvider>
      <AuthProvider>
        <DataProvider>
          <ClientAuthProvider>
            <Router>
              <PublicIntroLoader />
              <SiteRoutes />
            </Router>
          </ClientAuthProvider>
        </DataProvider>
      </AuthProvider>
    </ThemeProvider>
  </ErrorBoundary>
);

function PublicIntroLoader() {
  const loc = useLocation();
  if (loc.pathname.startsWith('/admin') || loc.pathname.startsWith('/portal')) return null;
  return <IntroLoader />;
}

export default App;
