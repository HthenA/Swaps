import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function JoinPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);

  const handleJoin = async () => {
    if (!id) return;
    setJoining(true);
    try {
      const res = await apiRequest("POST", `/api/games/${id}/join`, { name: name || "Player 2" });
      const data = await res.json() as { playerNum: number; token: string };
      localStorage.setItem(`game_token_${id}`, data.token);
      localStorage.setItem(`game_player_${id}`, String(data.playerNum));
      setLocation(`/game/${id}`);
    } catch (err: any) {
      toast({ title: "Failed to join", description: err.message, variant: "destructive" });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 gap-6 bg-background">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
          OverWord
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground max-w-md">
          You've been invited to play a word game!
        </p>
      </div>

      <Card className="p-6 w-full max-w-sm">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="joinName">Your Name</Label>
            <Input
              id="joinName"
              data-testid="input-join-name"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter your name"
              maxLength={20}
            />
          </div>
          <Button
            data-testid="button-join-game"
            onClick={handleJoin}
            disabled={joining}
            className="w-full"
          >
            {joining ? "Joining..." : "Join Game"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
