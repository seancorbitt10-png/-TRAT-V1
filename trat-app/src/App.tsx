import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';

// The hosted preview can't use #/path URLs, so it builds with VITE_MEMORY=1 to keep routes in memory.
const Router = import.meta.env.VITE_MEMORY ? MemoryRouter : HashRouter;
import { AppProvider } from './lib/store';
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

export default function App() {
  return (
    <AppProvider>
      <Router>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="businesses" element={<Businesses />} />
            <Route path="businesses/:id" element={<BusinessDetail />} />
            <Route path="content" element={<Content />} />
            <Route path="settings" element={<Settings />} />
            <Route path="agents" element={<ComingSoon title="Agents" blurb="Agents will run the day-to-day work of your businesses and report back to you." />} />
            <Route path="automation" element={<Automation />} />
            <Route path="results" element={<Results />} />
            <Route path="analytics" element={<ComingSoon title="Analytics" blurb="Traffic, sales and costs for each business, in one place." />} />
            <Route path="finance" element={<Finance />} />
            <Route path="*" element={<ComingSoon title="Page not found" blurb="That page doesn't exist. Use the menu to find your way back." />} />
          </Route>
        </Routes>
      </Router>
    </AppProvider>
  );
}
