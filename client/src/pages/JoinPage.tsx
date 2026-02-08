import { useEffect, useState } from "react";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Layers } from "lucide-react";

export default function JoinPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [joining, setJoining] = useState(false);
  const [autoJoined, setAutoJoined] = useState(false);

  useEffect(() => {
    if (!id || !user || autoJoined || joining) return;

    const existingToken = localStorage.getItem(`game_token_${id}`);
    if (existingToken) {
      setLocation(`/game/${id}`);
      return;
    }

    setAutoJoined(true);
    setJoining(true);
    const displayName = user.username || user.firstName || "Player";

    apiRequest("POST", `/api/games/${id}/join`, { name: displayName })
      .then(res => res.json())
      .then((data: { playerNum: number; token: string }) => {
        localStorage.setItem(`game_token_${id}`, data.token);
        localStorage.setItem(`game_player_${id}`, String(data.playerNum));
        setLocation(`/game/${id}`);
      })
      .catch((err: any) => {
        toast({ title: "Failed to join", description: err.message, variant: "destructive" });
        setJoining(false);
      });
  }, [id, user, autoJoined, joining]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 gap-6 bg-background">
        <div className="flex flex-col items-center gap-2 text-center">
          <Layers className="w-10 h-10 text-primary" />
          <h1 className="text-3xl font-black tracking-tight text-foreground">OverWord</h1>
          <p className="text-sm text-muted-foreground max-w-md">
            You've been invited to play a word game! Log in to join.
          </p>
        </div>
        <Card className="p-6 w-full max-w-sm text-center">
          <Button
            data-testid="button-login-to-join"
            onClick={() => {
              if (id) localStorage.setItem("pendingJoinGame", id);
              window.location.href = "/api/login";
            }}
            className="w-full"
          >
            Log In to Join
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Joining game...</p>
      </div>
    </div>
  );
}
