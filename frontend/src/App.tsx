import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { SmoothScroll } from './components/SmoothScroll';
import { WelcomePage } from './pages/WelcomePage';
import { HomePage } from './pages/HomePage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailsPage } from './pages/PropertyDetailsPage';
import { ExploreMapPage } from './pages/ExploreMapPage';
import { AuthPage } from './pages/AuthPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { BuilderPortalPage } from './pages/BuilderPortalPage';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { AboutPage, ContactPage, SupportPage } from './pages/AboutContactSupportPages';
import type { UserRole } from './types';

/** Strict authentication & optional role gate — no anonymous access to the app */
function RequireAuth({
  children,
  roles,
  requireVerifiedBuilder = false,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
  requireVerifiedBuilder?: boolean;
}) {
  const { user, authLoading } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="flex min-h-[calc(100vh-72px)] items-center justify-center bg-obsidian text-xs text-stone">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname + location.search }} replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }
  if (requireVerifiedBuilder && user.role === 'builder' && !user.is_verified) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

function LayoutShell() {
  const location = useLocation();
  const { pathname } = location;
  const { user } = useApp();
  const isWelcome = pathname === '/';
  const isAuth = pathname === '/auth';
  const isPortal =
    pathname.startsWith('/customer') ||
    pathname.startsWith('/builder') ||
    pathname.startsWith('/admin');
  const hideFooter =
    isWelcome ||
    isAuth ||
    isPortal ||
    pathname.startsWith('/map');

  return (
    <div className="flex min-h-screen flex-col bg-obsidian text-ivory">
      {!isWelcome && !isPortal && user && <Navbar />}
      <div className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="h-full"
          >
            <Routes location={location}>
              <Route path="/" element={<WelcomePage />} />
              <Route path="/auth" element={<AuthPage />} />

              {/* All main routes strictly require Sign In / Login first */}
              <Route path="/home" element={<RequireAuth><HomePage /></RequireAuth>} />
              <Route path="/properties" element={<RequireAuth><PropertiesPage /></RequireAuth>} />
              <Route path="/properties/:id" element={<RequireAuth><PropertyDetailsPage /></RequireAuth>} />
              <Route path="/map" element={<RequireAuth><ExploreMapPage /></RequireAuth>} />
              <Route path="/about" element={<RequireAuth><AboutPage /></RequireAuth>} />
              <Route path="/contact" element={<RequireAuth><ContactPage /></RequireAuth>} />
              <Route path="/support" element={<RequireAuth><SupportPage /></RequireAuth>} />

              {/* Role-Protected Portals:
                  - Customer: Customer Portal ONLY
                  - Builder:  Builder Portal + Customer Portal (can browse/save as customer)
                  - Admin:    Admin Portal + Customer Portal */}
              <Route path="/customer" element={<RequireAuth roles={['customer', 'builder', 'admin']}><CustomerPortalPage /></RequireAuth>} />
              <Route path="/builder" element={<RequireAuth roles={['builder']} requireVerifiedBuilder><BuilderPortalPage /></RequireAuth>} />
              <Route path="/admin" element={<RequireAuth roles={['admin']}><AdminPortalPage /></RequireAuth>} />

              <Route path="*" element={<Navigate to={user ? '/home' : '/auth'} replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </div>
      {!hideFooter && user && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <SmoothScroll />
        <LayoutShell />
      </BrowserRouter>
    </AppProvider>
  );
}
