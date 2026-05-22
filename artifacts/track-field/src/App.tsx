import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppStateProvider } from "@/lib/storage";

import Dashboard from "@/pages/dashboard";
import Students from "@/pages/students";
import Events from "@/pages/events";
import Assignments from "@/pages/assignments";
import Heats from "@/pages/heats";
import Results from "@/pages/results";
import Rankings from "@/pages/rankings";
import Finals from "@/pages/finals";
import Import from "@/pages/import";
import Settings from "@/pages/settings";
import { AppLayout } from "@/components/layout/AppLayout";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function Router() {
  return (
    <AppLayout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/students" component={Students} />
        <Route path="/events" component={Events} />
        <Route path="/assignments" component={Assignments} />
        <Route path="/heats" component={Heats} />
        <Route path="/results" component={Results} />
        <Route path="/rankings" component={Rankings} />
        <Route path="/finals" component={Finals} />
        <Route path="/import" component={Import} />
        <Route path="/settings" component={Settings} />
        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppStateProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </AppStateProvider>
    </QueryClientProvider>
  );
}

export default App;
