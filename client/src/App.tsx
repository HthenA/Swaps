import { useEffect } from "react";
import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import LandingPage from "@/pages/LandingPage";
import HomePage from "@/pages/HomePage";
import GamePage from "@/pages/GamePage";
import JoinPage from "@/pages/JoinPage";
import NotFound from "@/pages/not-found";

function AuthRouter() {
  const { user, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (user) {
      const pendingJoin = localStorage.getItem("pendingJoinGame");
      if (pendingJoin && pendingJoin.length > 0) {
        localStorage.removeItem("pendingJoinGame");
        setLocation(`/join/${pendingJoin}`);
      }
    }
  }, [user]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Switch>
      <Route path="/">
        {user ? <HomePage /> : <LandingPage />}
      </Route>
      <Route path="/game/:id" component={GamePage} />
      <Route path="/join/:id" component={JoinPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AuthRouter />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
