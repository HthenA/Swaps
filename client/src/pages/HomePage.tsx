import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { Game, AIDifficulty } from "@shared/schema";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Layers,
  LogOut,
  Shuffle,
  Link as LinkIcon,
  Bot,
  Trophy,
  Clock,
  Loader2,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

type GameWithPlayerNum = Game & { playerNum?: number };

function letterFromName(name?: string | null): string {
  if (!name) return "?";
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return trimmed[0].toUpperCase();
}

const AVATAR_COLORS = [
  "bg-rose-500", "bg-orange-500", "bg-amber-500", "bg-lime-500",
  "bg-emerald-500", "bg-teal-500", "bg-cyan-500", "bg-sky-500",
  "bg-indigo-500", "bg-violet-500", "bg-fuchsia-500", "bg-pink-500",
];

export function colorForName(name?: string | null): string {
  if (!name) return "bg-muted";
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function LetterAvatar({ name, size = "md" }: { name?: string | null; size?: "sm" | "md" | "lg" }) {
  const dim = size === "sm" ? "w-7 h-7 text-xs" : size === "lg" ? "w-10 h-10 text-base" : "w-8 h-8 text-sm";
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center font-bold text-white shrink-0 ${colorForName(name)}`}
      data-testid={`avatar-${(name || "unknown").toLowerCase().replace(/\s+/g, "-")}`}
    >
      {letterFromName(name)}
    </div>
  );
}

export default function HomePage() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [showUsername, setShowUsername] = useState(false);
  const [usernameInput, setUsernameInput] = useState("");
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>("medium");
  const [copiedGameId, setCopiedGameId] = useState<string | null>(null);
  const [waitingGameId, setWaitingGameId] = useState<string | null>(null);

  useEffect(() => {
    if (user && !user.username) {
      setShowUsername(true);
      setUsernameInput(user.firstName || "");
    }
  }, [user]);

  const { data: activeGames = [], isLoading: loadingActive } = useQuery<GameWithPlayerNum[]>({
    queryKey: ["/api/user/games/active"],
    enabled: !!user,
    refetchInterval: 8000,
    refetchOnWindowFocus: true,
  });

  const { data: pastGames = [], isLoading: loadingPast } = useQuery<GameWithPlayerNum[]>({
    queryKey: ["/api/user/games/history"],
    enabled: !!user,
  });

  const setUsernameMutation = useMutation({
    mutationFn: async (username: string) => {
      const res = await apiRequest("POST", "/api/user/username", { username });
      return res.json();
    },
    onSuccess: () => {
      setShowUsername(false);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      toast({ title: "Username set!" });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const createGameMutation = useMutation({
    mutationFn: async (opts: { gameMode: string; aiDifficulty?: AIDifficulty }) => {
      const res = await apiRequest("POST", "/api/games", opts);
      return res.json();
    },
    onSuccess: (data) => {
      const newGame = data.game || data;
      const newId = newGame.id;
      if (data.player1Token) {
        localStorage.setItem(`game_token_${newId}`, data.player1Token);
        localStorage.setItem(`game_player_${newId}`, "1");
      }
      queryClient.invalidateQueries({ queryKey: ["/api/user/games/active"] });
      setLocation(`/game/${newId}`);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const matchMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/games/match", {});
      return res.json();
    },
    onSuccess: (data) => {
      const newGame = data.game;
      const newId = newGame.id;
      if (data.player1Token) {
        localStorage.setItem(`game_token_${newId}`, data.player1Token);
        localStorage.setItem(`game_player_${newId}`, "1");
      }
      queryClient.invalidateQueries({ queryKey: ["/api/user/games/active"] });
      setLocation(`/game/${newId}`);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const respondInviteMutation = useMutation({
    mutationFn: async ({ gameId, accept }: { gameId: string; accept: boolean }) => {
      const res = await apiRequest("POST", `/api/games/${gameId}/respond-invite`, { accept });
      return res.json();
    },
    onSuccess: (data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/games/active"] });
      if (data.accepted) {
        if (data.player2Token) {
          localStorage.setItem(`game_token_${vars.gameId}`, data.player2Token);
          localStorage.setItem(`game_player_${vars.gameId}`, "2");
        }
        setLocation(`/game/${vars.gameId}`);
      } else {
        toast({ title: "Invitation declined" });
      }
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const handleCopyLink = (gameId: string) => {
    const link = `${window.location.origin}/join/${gameId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopiedGameId(gameId);
      toast({ title: "Link copied!", description: "Send this to your friend." });
      setTimeout(() => setCopiedGameId(null), 2000);
    });
  };

  const displayName = user?.username || user?.firstName || "Player";

  const pendingInvites = activeGames.filter(g => g.pendingInvite && g.playerNum === 2);
  const playableGames = activeGames.filter(g => !g.pendingInvite || g.playerNum === 1);

  const yourTurnGames = playableGames.filter(g => {
    if (g.pendingInvite) return false;
    if (g.gameMode === "ai") return g.currentPlayer === 1;
    return g.playerNum === g.currentPlayer;
  });

  const theirTurnGames = playableGames.filter(g => {
    if (g.pendingInvite) return true;
    if (!g.player2UserId || g.player2UserId === "Waiting...") return true;
    if (g.gameMode === "ai") return g.currentPlayer === 2;
    return g.playerNum !== g.currentPlayer;
  });

  if (showUsername) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="p-6 w-full max-w-sm">
          <div className="flex flex-col gap-4">
            <div className="text-center">
              <Layers className="w-8 h-8 text-primary mx-auto mb-2" />
              <h2 className="text-xl font-bold text-foreground">Choose a Username</h2>
              <p className="text-sm text-muted-foreground mt-1">This is how other players will see you.</p>
            </div>
            <Input
              data-testid="input-username"
              value={usernameInput}
              onChange={e => setUsernameInput(e.target.value)}
              placeholder="Enter username"
              maxLength={20}
            />
            <Button
              data-testid="button-set-username"
              onClick={() => setUsernameMutation.mutate(usernameInput)}
              disabled={setUsernameMutation.isPending || usernameInput.trim().length < 2}
            >
              {setUsernameMutation.isPending ? "Saving..." : "Continue"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" />
            <span className="text-xl font-black tracking-tight">ReWord</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <LetterAvatar name={displayName} />
              <span className="text-sm font-medium text-foreground hidden sm:inline" data-testid="text-username">
                {displayName}
              </span>
            </div>
            <Button variant="ghost" size="icon" onClick={() => logout()} data-testid="button-logout">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-6">
        <section>
          <h2 className="text-lg font-bold text-foreground mb-3">New Game</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Shuffle className="w-5 h-5 text-primary" />
                <span className="font-semibold text-sm text-foreground">Match Me</span>
              </div>
              <p className="text-xs text-muted-foreground">Get matched with a random opponent.</p>
              <Button
                data-testid="button-match-me"
                onClick={() => matchMutation.mutate()}
                disabled={matchMutation.isPending}
                className="mt-auto"
              >
                {matchMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Find Opponent"}
              </Button>
            </Card>

            <Card className="p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-primary" />
                <span className="font-semibold text-sm text-foreground">Invite a Friend</span>
              </div>
              <p className="text-xs text-muted-foreground">Create a game and share the link.</p>
              <Button
                data-testid="button-invite-friend"
                onClick={() => createGameMutation.mutate({ gameMode: "online" })}
                disabled={createGameMutation.isPending}
                className="mt-auto"
              >
                {createGameMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Game"}
              </Button>
            </Card>

            <Card className="p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-primary" />
                <span className="font-semibold text-sm text-foreground">Play Computer</span>
              </div>
              <Select value={aiDifficulty} onValueChange={v => setAiDifficulty(v as AIDifficulty)}>
                <SelectTrigger data-testid="select-ai-difficulty" className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
              <Button
                data-testid="button-play-ai"
                onClick={() => createGameMutation.mutate({ gameMode: "ai", aiDifficulty })}
                disabled={createGameMutation.isPending}
                className="mt-auto"
              >
                {createGameMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Start Game"}
              </Button>
            </Card>
          </div>
        </section>

        {waitingGameId && (
          <Card className="p-4 border-primary/30">
            <div className="flex items-center gap-2 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span className="text-foreground font-medium">Waiting for an opponent...</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation(`/game/${waitingGameId}`)}
                className="ml-auto"
              >
                View Game
              </Button>
            </div>
          </Card>
        )}

        {pendingInvites.length > 0 && (
          <section>
            <h2 className="text-lg font-bold text-foreground mb-3">
              Game Invitations
            </h2>
            <div className="flex flex-col gap-2">
              {pendingInvites.map(g => (
                <Card key={g.id} className="p-3 flex items-center gap-3" data-testid={`invite-${g.id}`}>
                  <LetterAvatar name={g.player1Name} size="lg" />
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="text-sm text-foreground">
                      <span className="font-bold">{g.player1Name}</span>{" "}
                      wants to play with you
                    </div>
                    <div className="text-xs text-muted-foreground">
                      They've already played the first word.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => respondInviteMutation.mutate({ gameId: g.id, accept: false })}
                      disabled={respondInviteMutation.isPending}
                      data-testid={`button-decline-${g.id}`}
                    >
                      Decline
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => respondInviteMutation.mutate({ gameId: g.id, accept: true })}
                      disabled={respondInviteMutation.isPending}
                      data-testid={`button-accept-${g.id}`}
                    >
                      Accept
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        {(loadingActive) ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            Loading games...
          </div>
        ) : (
          <>
            {yourTurnGames.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-primary" />
                  Your Turn
                </h2>
                <div className="flex flex-col gap-2">
                  {yourTurnGames.map(g => (
                    <GameRow key={g.id} game={g} userId={user?.id} onCopy={handleCopyLink} copiedId={copiedGameId} onNavigate={setLocation} />
                  ))}
                </div>
              </section>
            )}

            {theirTurnGames.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-muted-foreground" />
                  Their Turn
                </h2>
                <div className="flex flex-col gap-2">
                  {theirTurnGames.map(g => (
                    <GameRow key={g.id} game={g} userId={user?.id} onCopy={handleCopyLink} copiedId={copiedGameId} onNavigate={setLocation} />
                  ))}
                </div>
              </section>
            )}

            {activeGames.length === 0 && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No active games. Start a new one above!
              </div>
            )}
          </>
        )}

        <section>
          <h2 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            Past Games
          </h2>
          {loadingPast ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Loading...
            </div>
          ) : pastGames.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No finished games yet.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {pastGames.map(g => (
                <PastGameRow
                  key={g.id}
                  game={g}
                  userId={user?.id}
                  onPlayAgain={(game) => {
                    if (game.gameMode === "ai") {
                      createGameMutation.mutate({ gameMode: "ai", aiDifficulty: game.aiDifficulty || "medium" });
                    } else {
                      createGameMutation.mutate({ gameMode: "online" });
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function GameRow({
  game,
  userId,
  onCopy,
  copiedId,
  onNavigate,
}: {
  game: GameWithPlayerNum;
  userId?: string;
  onCopy: (id: string) => void;
  copiedId: string | null;
  onNavigate: (path: string) => void;
}) {
  const isP1 = game.playerNum === 1 || game.player1UserId === userId;
  const myName = isP1 ? game.player1Name : game.player2Name;
  const opponentName = isP1 ? game.player2Name : game.player1Name;
  const myScore = isP1 ? game.player1Score : game.player2Score;
  const opponentScore = isP1 ? game.player2Score : game.player1Score;
  const isWaiting = opponentName === "Waiting..." || (!game.player2UserId || game.player2UserId === "");

  return (
    <Card
      className="p-3 flex items-center justify-between gap-3 cursor-pointer hover-elevate"
      onClick={() => onNavigate(`/game/${game.id}`)}
      data-testid={`game-row-${game.id}`}
    >
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-foreground truncate">{myName}</span>
          <span className="text-xs text-muted-foreground">vs</span>
          <span className="text-sm font-medium text-foreground truncate">
            {isWaiting ? "Waiting..." : opponentName}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{myScore} - {opponentScore}</span>
          {game.gameMode === "ai" && (
            <span className="px-1.5 py-0.5 bg-muted rounded text-[10px]">
              AI {game.aiDifficulty}
            </span>
          )}
          {game.gameMode === "match" && (
            <span className="px-1.5 py-0.5 bg-muted rounded text-[10px]">Matched</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {isWaiting && game.gameMode === "online" && (
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => { e.stopPropagation(); onCopy(game.id); }}
            data-testid={`button-copy-link-${game.id}`}
          >
            {copiedId === game.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </Button>
        )}
        <Button variant="outline" size="sm" data-testid={`button-open-game-${game.id}`}>
          Play
        </Button>
      </div>
    </Card>
  );
}

function PastGameRow({
  game,
  userId,
  onPlayAgain,
}: {
  game: GameWithPlayerNum;
  userId?: string;
  onPlayAgain: (game: GameWithPlayerNum) => void;
}) {
  const isP1 = game.playerNum === 1 || game.player1UserId === userId;
  const myName = isP1 ? game.player1Name : game.player2Name;
  const opponentName = isP1 ? game.player2Name : game.player1Name;
  const myScore = isP1 ? game.player1Score : game.player2Score;
  const opponentScore = isP1 ? game.player2Score : game.player1Score;
  const iWon = game.winnerUserId === userId;
  const isTie = !game.winnerUserId && !game.winnerName;

  return (
    <Card className="p-3 flex items-center justify-between gap-3" data-testid={`past-game-${game.id}`}>
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-sm font-medium truncate ${iWon ? "text-primary font-bold" : "text-foreground"}`}>
            {myName}
          </span>
          <span className="text-xs text-muted-foreground">vs</span>
          <span className={`text-sm font-medium truncate ${!iWon && !isTie ? "text-primary font-bold" : "text-foreground"}`}>
            {opponentName}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className={iWon ? "text-primary font-bold" : ""}>{myScore}</span>
          <span>-</span>
          <span className={!iWon && !isTie ? "text-primary font-bold" : ""}>{opponentScore}</span>
          {iWon && <span className="text-primary font-semibold">Won</span>}
          {!iWon && !isTie && <span className="text-destructive font-semibold">Lost</span>}
          {isTie && <span className="text-muted-foreground font-semibold">Tie</span>}
          {game.gameMode === "ai" && (
            <span className="px-1.5 py-0.5 bg-muted rounded text-[10px]">AI {game.aiDifficulty}</span>
          )}
        </div>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onPlayAgain(game)}
        data-testid={`button-play-again-${game.id}`}
      >
        <RotateCcw className="w-3.5 h-3.5 mr-1" />
        Play Again
      </Button>
    </Card>
  );
}
