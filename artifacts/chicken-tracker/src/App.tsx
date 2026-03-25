import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import Dashboard from "./pages/dashboard";
import DailyRecords from "./pages/daily-records";
import Report from "./pages/report";
import Expenses from "./pages/expenses";
import FeedFormulationPage from "./pages/feed-formulation";
import EggProductionPage from "./pages/egg-production";
import Settings from "./pages/settings";
import UserManagement from "./pages/user-management";
import FlocksPage from "./pages/flocks";
import FarmsPage from "./pages/farms";
import LoginPage from "./pages/login";
import { AuthProvider, useAuth } from "./lib/auth";
import { FlockProvider } from "./lib/flock-context";
import { OfflineProvider } from "./lib/offline-context";
import { playBell } from "./lib/sounds";

const queryClient = new QueryClient({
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
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/records" component={DailyRecords} />
      <Route path="/report" component={Report} />
      <Route path="/expenses" component={Expenses} />
      <Route path="/feed" component={FeedFormulationPage} />
      <Route path="/production" component={EggProductionPage} />
      <Route path="/settings" component={Settings} />
      <Route path="/users" component={UserManagement} />
      <Route path="/flocks" component={FlocksPage} />
      <Route path="/farms" component={FarmsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();
  const qc = useQueryClient();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <OfflineProvider
      onSyncComplete={(synced) => {
        /* Refresh all cached data after syncing queued mutations */
        qc.invalidateQueries({ queryKey: ["/api/daily-records"] });
        qc.invalidateQueries({ queryKey: ["/api/expenses"] });
        qc.invalidateQueries({ queryKey: ["/api/summary"] });
        console.log(`[Offline] Synced ${synced} queued mutation(s)`);
        playBell();
      }}
    >
      <FlockProvider>
        <Router />
      </FlockProvider>
    </OfflineProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
