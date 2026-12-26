import { HashRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';

// The hosted preview can't use #/path URLs, so it builds with VITE_MEMORY=1 to keep routes in memory.
const Router = import.meta.env.VITE_MEMORY ? MemoryRouter : HashRouter;
import { AppProvider } from './lib/store';
import { AuthProvider, useAuth } from './lib/authctx';
import { AuthScreen } from './components/AuthScreen';
import { SetPassword } from './components/SetPassword';
import { Sync } from './components/Sync';
import { BackgroundProvider } from './lib/backgroundctx';
import { DeskProvider } from './lib/deskctx';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Businesses from './pages/Businesses';
import BusinessDetail from './pages/BusinessDetail';
import Settings from './pages/Settings';
import Admin from './pages/Admin';
import Analytics from './pages/Analytics';
import NotFound from './pages/NotFound';
import Legal from './pages/Legal';
import Run from './pages/Run';
import Shops from './pages/Shops';
import Leads from './pages/Leads';
import ForShops from './pages/ForShops';
import Book from './pages/Book';
import Clients from './pages/Clients';
import Start from './pages/Start';

/** Pages anyone can open: the legal pages, the pages for shop owners, booking a call and a client's own sign-up page. */
const isPublic = (pathname: string) => pathname.startsWith('/legal/') || pathname.startsWith('/book/') || pathname.startsWith('/start/') || pathname === '/for-shops' || pathname.startsWith('/for-shops/');
/** Pages of the app itself. Signed out, these show the front page; any other address is a page that doesn't exist. */
const APP_PAGE = /^\/($|businesses|run\/|prospects|shops|clients|leads|analytics|settings|admin)/;

/** When sign-in is turned on, nothing in the app shows until someone is signed in. */
function Gate({ children }: { children: React.ReactNode }) {
  const { enabled, session, recovery } = useAuth();
  const { pathname } = useLocation();
  if (enabled && session && recovery) return <SetPassword />;
  if (!enabled || session || isPublic(pathname)) return <>{children}</>;
  return APP_PAGE.test(pathname) ? <AuthScreen /> : <NotFound />;
}

export default function App() {
  return (
    <AuthProvider>
    <AppProvider>
      <Sync />
      <BackgroundProvider>
      <DeskProvider>
      <Router>
      <Gate>
        <Routes>
          <Route path="legal/:page" element={<Legal />} />
          <Route path="for-shops" element={<ForShops />} />
          <Route path="for-shops/:biz" element={<ForShops />} />
          <Route path="book/:slug" element={<Book />} />
          <Route path="start/:token" element={<Start />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="businesses" element={<Businesses />} />
            <Route path="businesses/:id" element={<BusinessDetail />} />
            <Route path="run/:instanceId" element={<Run />} />
            <Route path="prospects" element={<Shops />} />
            <Route path="shops" element={<Navigate to="/prospects" replace />} />
            <Route path="clients" element={<Clients />} />
            <Route path="leads" element={<Leads />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="admin" element={<Admin />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Gate>
      </Router>
      </DeskProvider>
      </BackgroundProvider>
    </AppProvider>
    </AuthProvider>
  );
}
