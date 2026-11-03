import { Switch, Route, Router as WouterRouter, useLocation, Link } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import { QueryClient, QueryClientProvider, useQueryClient, QueryCache, MutationCache } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Pill } from "lucide-react";
import Dashboard from "./pages/dashboard";
import DailyRecords from "./pages/daily-records";
import Report from "./pages/report";
import Expenses from "./pages/expenses";
import FeedFormulationPage from "./pages/feed-formulation";
import EggProductionPage from "./pages/egg-production";
import TreatmentsPage from "./pages/treatments";
import Settings from "./pages/settings";
import UserManagement from "./pages/user-management";
import FlocksPage from "./pages/flocks";
import FarmsPage from "./pages/farms";
import BroilerDailyPage from "./pages/broiler-daily";
import EggSalesPage from "./pages/egg-sales";
import BirdSalesPage from "./pages/bird-sales";
import CustomerProfile from "./pages/customer-profile";
import LoansPage from "./pages/loans";
import DonationsPage from "./pages/donations";
import ClientFarmsPage from "./pages/client-farms";
import LoginPage from "./pages/login";
import { FarmAmbience } from "./components/farm-ambience";
import { Layout } from "./components/layout";
import { WithdrawalBanner } from "./components/withdrawal-banner";
import { AuthProvider, useAuth } from "./lib/auth";
import { FlockProvider, useFlock } from "./lib/flock-context";
import { OfflineProvider } from "./lib/offline-context";
import { playBell } from "./lib/sounds";

function dispatchUnauthorized() {
  window.dispatchEvent(new Event("spf:unauthorized"));
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if ((error as any)?.status === 401) dispatchUnauthorized();
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if ((error as any)?.status === 401) dispatchUnauthorized();
    },
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background text-foreground">
      <div className="text-center space-y-4">
        <h1 className="text-6xl font-display font-bold text-primary">404</h1>
        <p className="text-xl text-muted-foreground">Page not found</p>
        <a href="/" className="inline-block mt-4 px-6 py-2 bg-primary text-primary-foreground rounded-xl">Go Home</a>
      </div>
    </div>
  );
}

function Router() {
  const [location] = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        style={{ minHeight: "100%" }}
      >
        <WithdrawalBanner />
        {location === "/" && (
          <Link
            href="/treatments"
            className="fixed bottom-6 right-4 z-40 inline-flex items-center gap-2 px-4 py-3 bg-primary text-primary-foreground rounded-full shadow-lg font-semibold hover:opacity-90 transition-opacity"
          >
            <Pill className="w-5 h-5" />
            Treatments
          </Link>
        )}
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/records" component={DailyRecords} />
          <Route path="/report" component={Report} />
          <Route path="/expenses" component={Expenses} />
          <Route path="/feed" component={FeedFormulationPage} />
          <Route path="/production" component={EggProductionPage} />
          <Route path="/treatments" component={TreatmentsPage} />
          <Route path="/settings" component={Settings} />
          <Route path="/users" component={UserManagement} />
          <Route path="/flocks" component={FlocksPage} />
          <Route path="/farms" component={FarmsPage} />
          <Route path="/broiler" component={BroilerDailyPage} />
          <Route path="/egg-sales" component={EggSalesPage} />
          <Route path="/bird-sales" component={BirdSalesPage} />
          <Route path="/customers/:id" component={CustomerProfile} />
          <Route path="/loans" component={LoansPage} />
          <Route path="/donations" component={DonationsPage} />
          <Route path="/clients" component={ClientFarmsPage} />
          <Route component={NotFound} />
        </Switch>
      </motion.div>
    </AnimatePresence>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();
  const qc = useQueryClient();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <FlockProvider>
    <OfflineProvider
      onSyncComplete={(synced) => {
        // Queued mutations can affect any flock-scoped operational or
        // financial resource, including manually-created query keys.
        qc.invalidateQueries({
          predicate: query => !String(query.queryKey[0] ?? "").includes("/api/auth")
            && !String(query.queryKey[0] ?? "").includes("/api/flocks")
            && !String(query.queryKey[0] ?? "").includes("/api/active-flock"),
        });
        console.log(`[Offline] Synced ${synced} queued mutation(s)`);
        playBell();
      }}
    >
      <FlockDataBoundary><Router /></FlockDataBoundary>
    </OfflineProvider>
    </FlockProvider>
  );
}

// Pages that work before a farm has any flock (setting up a brand-new farm).
const NO_FLOCK_PAGES = ["/flocks", "/settings", "/users", "/clients", "/farms"];

function FlockDataBoundary({ children }: { children: ReactNode }) {
  const { isLoading, isSwitching, flocks, activeFlock } = useFlock();
  const [location] = useLocation();
  const { user } = useAuth();
  if (isLoading || isSwitching) {
    return <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>;
  }
  if (user?.farmId && !activeFlock && flocks.length === 0 && !NO_FLOCK_PAGES.some(p => location.startsWith(p))) {
    return <NoFlockWelcome canCreate={user.role === "admin" || user.role === "manager"} />;
  }
  return <>{children}</>;
}

function NoFlockWelcome({ canCreate }: { canCreate: boolean }) {
  return (
    <Layout>
      <div className="max-w-lg mx-auto text-center py-12">
        <div className="w-16 h-16 mx-auto rounded-full bg-primary/10 text-primary flex items-center justify-center text-3xl mb-4">🐣</div>
        <h1 className="text-2xl font-display font-bold text-foreground">Welcome to your farm</h1>
        <p className="text-muted-foreground mt-2">
          {canCreate
            ? "Start by adding your first flock — the number of birds and the day they arrived. Everything else (feed plan, vaccination calendar, reports) is set up from there."
            : "Your farm has no flocks yet. Ask the farm's admin or manager to add the first flock."}
        </p>
        {canCreate && (
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <Link href="/flocks" className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold shadow-md">
              Add your first flock
            </Link>
            <Link href="/settings" className="px-5 py-2.5 border border-border rounded-xl font-semibold text-foreground hover:bg-muted">
              Add your farm's logo
            </Link>
          </div>
        )}
      </div>
    </Layout>
  );
}

function App() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // When a new service worker takes control, reload to get the freshest assets.
    const handleControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
        <FarmAmbience />
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
