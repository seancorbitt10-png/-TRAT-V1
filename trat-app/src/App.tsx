import { HashRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// The hosted preview can't use #/path URLs, so it builds with VITE_MEMORY=1 to keep routes in memory.
const Router = import.meta.env.VITE_MEMORY ? MemoryRouter : HashRouter;
import { AppProvider } from './lib/store';
import { AuthProvider, useAuth } from './lib/authctx';
import { AuthScreen } from './components/AuthScreen';
import { Sync } from './components/Sync';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Businesses from './pages/Businesses';
import BusinessDetail from './pages/BusinessDetail';
import Content from './pages/Content';
import Settings from './pages/Settings';
import ComingSoon from './pages/ComingSoon';
import Automation from './pages/Automation';
import Results from './pages/Results';
import Finance from './pages/Finance';
import Legal from './pages/Legal';
import Run from './pages/Run';
import Shops from './pages/Shops';
import Leads from './pages/Leads';
import ForShops from './pages/ForShops';

/** When sign-in is turned on, nothing in the app shows until someone is signed in. The legal pages and the public For shops page are the exceptions. */
function Gate({ children }: { children: React.ReactNode }) {
  const { enabled, session } = useAuth();
  const { pathname } = useLocation();
  return enabled && !session && !pathname.startsWith('/legal/') && pathname !== '/for-shops' ? <AuthScreen /> : <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
    <AppProvider>
      <Sync />
      <Router>
      <Gate>
        <Routes>
          <Route path="legal/:page" element={<Legal />} />
          <Route path="for-shops" element={<ForShops />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="businesses" element={<Businesses />} />
            <Route path="businesses/:id" element={<BusinessDetail />} />
            <Route path="run/:instanceId" element={<Run />} />
            <Route path="shops" element={<Shops />} />
            <Route path="leads" element={<Leads />} />
            <Route path="content" element={<Content />} />
            <Route path="settings" element={<Settings />} />
            <Route path="automation" element={<Automation />} />
            <Route path="results" element={<Results />} />
            <Route path="finance" element={<Finance />} />
            <Route path="*" element={<ComingSoon title="Page not found" blurb="That page doesn't exist. Use the menu to find your way back." />} />
          </Route>
        </Routes>
      </Gate>
      </Router>
    </AppProvider>
    </AuthProvider>
  );
}
