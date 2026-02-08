import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Game, PlacedTile, GameMode, AIDifficulty, WordHistoryEntry } from "@shared/schema";
import { GameBoard } from "@/components/GameBoard";
import { TileRack } from "@/components/TileRack";
import { ScorePanel } from "@/components/ScorePanel";
import { GameControls } from "@/components/GameControls";
import { WordHistory } from "@/components/WordHistory";
import { NewGameDialog } from "@/components/NewGameDialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { PendingTile } from "@/lib/gameLogic";
import { validatePlacement } from "@/lib/gameLogic";
import { useGameWebSocket } from "@/lib/useWebSocket";
import { Plus, RotateCcw, Copy, Check, Loader2 } from "lucide-react";

export default function GamePage() {
  const { toast } = useToast();
  const params = useParams<{ id?: string }>();
  const [, setLocation] = useLocation();
  const [gameId, setGameId] = useState<string | null>(params.id || null);
  const [showNewGame, setShowNewGame] = useState(false);
  const [selectedRackIndex, setSelectedRackIndex] = useState<number | null>(null);
  const [pendingTiles, setPendingTiles] = useState<PendingTile[]>([]);
  const [invalidCells, setInvalidCells] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const playerToken = gameId ? localStorage.getItem(`game_token_${gameId}`) : null;
  const storedPlayerNum = gameId ? localStorage.getItem(`game_player_${gameId}`) : null;

  const gameQueryKey = playerToken
    ? ["/api/games", gameId, `?token=${playerToken}`]
    : ["/api/games", gameId];

  const [aiPolling, setAiPolling] = useState(false);

  const { data: game, isLoading: gameLoading } = useQuery<Game & { playerNum?: number }>({
    queryKey: gameQueryKey,
    enabled: !!gameId,
    queryFn: async () => {
      const url = playerToken
        ? `/api/games/${gameId}?token=${playerToken}`
        : `/api/games/${gameId}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch game");
      return res.json();
    },
    refetchInterval: aiPolling ? 1500 : false,
  });

  useEffect(() => {
    setAiPolling(
      !!game && game.gameMode === "ai" && game.currentPlayer === 2 && !game.isGameOver
    );
  }, [game?.gameMode, game?.currentPlayer, game?.isGameOver]);

  const onWsUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: gameQueryKey });
  }, [gameId, playerToken]);

  useGameWebSocket(
    game?.gameMode === "online" ? gameId : null,
    playerToken,
    onWsUpdate
  );

  useEffect(() => {
    if (params.id && params.id !== gameId) {
      setGameId(params.id);
      setPendingTiles([]);
      setSelectedRackIndex(null);
    }
  }, [params.id]);

  const createGameMutation = useMutation({
    mutationFn: async (options: {
      player1Name: string;
      player2Name: string;
      gameMode: GameMode;
      aiDifficulty?: AIDifficulty;
    }) => {
      const res = await apiRequest("POST", "/api/games", {
        player1Name: options.player1Name,
        player2Name: options.player2Name,
        gameMode: options.gameMode,
        aiDifficulty: options.aiDifficulty,
      });
      return res.json() as Promise<any>;
    },
    onSuccess: (data, variables) => {
      const newGame = data.game || data;
      const newId = newGame.id;
      setGameId(newId);
      setShowNewGame(false);
      setPendingTiles([]);

      if (variables.gameMode === "online") {
        localStorage.setItem(`game_token_${newId}`, data.player1Token);
        localStorage.setItem(`game_player_${newId}`, "1");
      }

      setLocation(`/game/${newId}`);
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error creating game", description: err.message, variant: "destructive" });
    },
  });

  const playMoveMutation = useMutation({
    mutationFn: async (tiles: PlacedTile[]) => {
      const body: any = { tiles };
      if (playerToken) body.token = playerToken;
      const res = await apiRequest("POST", `/api/games/${gameId}/move`, body);
      return res.json() as Promise<{ game: Game; words: { word: string; score: number }[]; totalScore: number }>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: gameQueryKey });
      setPendingTiles([]);
      setSelectedRackIndex(null);
      setInvalidCells(new Set());

      if (data.game.isGameOver) {
        const winner = data.game.player1Score > data.game.player2Score
          ? data.game.player1Name
          : data.game.player2Score > data.game.player1Score
            ? data.game.player2Name
            : null;
        toast({
          title: "Game Over!",
          description: winner ? `${winner} wins!` : "It's a tie!",
        });
      }
    },
    onError: (err: Error) => {
      toast({ title: "Invalid move", description: err.message, variant: "destructive" });
    },
  });

  const passTurnMutation = useMutation({
    mutationFn: async () => {
      const body: any = {};
      if (playerToken) body.token = playerToken;
      const res = await apiRequest("POST", `/api/games/${gameId}/pass`, body);
      return res.json() as Promise<Game>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameQueryKey });
      setPendingTiles([]);
      setSelectedRackIndex(null);
    },
  });

  const resignMutation = useMutation({
    mutationFn: async () => {
      const body: any = {};
      if (playerToken) body.token = playerToken;
      const res = await apiRequest("POST", `/api/games/${gameId}/resign`, body);
      return res.json() as Promise<Game>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: gameQueryKey });
      setPendingTiles([]);
      toast({
        title: "Game Over",
        description: `${data.currentPlayer === 1 ? data.player1Name : data.player2Name} resigned.`,
      });
    },
  });

  const myPlayerNum = game?.gameMode === "online"
    ? ((game as any).playerNum || Number(storedPlayerNum) || 0)
    : game?.currentPlayer || 1;

  const isMyTurn = game?.gameMode === "online"
    ? myPlayerNum === game?.currentPlayer
    : game?.gameMode === "ai"
      ? game?.currentPlayer === 1
      : true;

  const currentRack = game
    ? game.currentPlayer === 1 ? game.player1Rack : game.player2Rack
    : [];

  const usedRackIndices = new Set(pendingTiles.map(t => t.rackIndex));

  const handleCellClick = useCallback((row: number, col: number) => {
    if (!game || game.isGameOver || !isMyTurn) return;

    const existingPendingIdx = pendingTiles.findIndex(t => t.row === row && t.col === col);
    if (existingPendingIdx >= 0) {
      setPendingTiles(prev => prev.filter((_, i) => i !== existingPendingIdx));
      setInvalidCells(new Set());
      return;
    }

    if (selectedRackIndex === null) return;

    const letter = currentRack[selectedRackIndex];
    if (!letter) return;

    setPendingTiles(prev => [...prev, { letter, row, col, rackIndex: selectedRackIndex }]);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, [game, selectedRackIndex, currentRack, pendingTiles, isMyTurn]);

  const handleSubmit = useCallback(() => {
    if (!game || pendingTiles.length === 0) return;

    const validation = validatePlacement(game.board, pendingTiles);
    if (!validation.valid) {
      toast({ title: "Invalid placement", description: validation.error, variant: "destructive" });
      setInvalidCells(new Set(pendingTiles.map(t => `${t.row},${t.col}`)));
      return;
    }

    const tiles: PlacedTile[] = pendingTiles.map(t => ({
      row: t.row,
      col: t.col,
      letter: t.letter,
      isOverlay: game.board[t.row][t.col].letter !== null,
    }));

    playMoveMutation.mutate(tiles);
  }, [game, pendingTiles, toast, playMoveMutation]);

  const handleRecall = useCallback(() => {
    setPendingTiles([]);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, []);

  const handleShuffle = useCallback(() => {
    if (!game) return;
    const rack = game.currentPlayer === 1 ? [...game.player1Rack] : [...game.player2Rack];
    for (let i = rack.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rack[i], rack[j]] = [rack[j], rack[i]];
    }
    queryClient.setQueryData(gameQueryKey, {
      ...game,
      ...(game.currentPlayer === 1 ? { player1Rack: rack } : { player2Rack: rack }),
    });
  }, [game, gameId, gameQueryKey]);

  const handleCopyLink = useCallback(() => {
    if (!gameId) return;
    const link = `${window.location.origin}/join/${gameId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      toast({ title: "Link copied!", description: "Send this link to your friend." });
      setTimeout(() => setCopied(false), 2000);
    });
  }, [gameId, toast]);

  if (!gameId && !gameLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 gap-6 bg-background">
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
            OverWord
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-md">
            A word game where you can play letters over existing tiles to transform words.
            Change BREAD into DREAD, extend BLEED into BLEEDER, and outscore your opponent!
          </p>
        </div>
        <Button
          data-testid="button-new-game-landing"
          size="lg"
          onClick={() => setShowNewGame(true)}
        >
          <Plus className="w-5 h-5 mr-2" />
          New Game
        </Button>
        <NewGameDialog
          open={showNewGame}
          onOpenChange={setShowNewGame}
          onCreateGame={(opts) => createGameMutation.mutate(opts)}
          isCreating={createGameMutation.isPending}
        />
      </div>
    );
  }

  if (gameLoading || !game) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin" />
          Loading game...
        </div>
      </div>
    );
  }

  const currentPlayerName = game.currentPlayer === 1 ? game.player1Name : game.player2Name;
  const wordHistory: WordHistoryEntry[] = (game.wordHistory as WordHistoryEntry[]) || [];
  const isWaitingForAI = game.gameMode === "ai" && game.currentPlayer === 2 && !game.isGameOver;
  const isWaitingForOpponent = game.gameMode === "online" && !isMyTurn && !game.isGameOver;
  const showShareLink = game.gameMode === "online" && myPlayerNum === 1;

  return (
    <div className="flex flex-col items-center min-h-screen bg-background">
      <header className="w-full flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-foreground">
          OverWord
        </h1>
        <div className="flex items-center gap-2">
          {game.gameMode === "ai" && (
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-md" data-testid="badge-mode">
              vs {game.aiDifficulty === "hard" ? "HAL 9000" : game.aiDifficulty === "easy" ? "Rookie Bot" : "WordBot"}
            </span>
          )}
          {game.gameMode === "online" && (
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-md" data-testid="badge-mode">
              Online
            </span>
          )}
          <Button
            data-testid="button-new-game-header"
            variant="outline"
            size="sm"
            onClick={() => setShowNewGame(true)}
          >
            <Plus className="w-4 h-4 mr-1" />
            New
          </Button>
        </div>
      </header>

      <main className="flex flex-col items-center gap-3 sm:gap-4 p-3 sm:p-4 w-full max-w-2xl flex-1">
        <ScorePanel
          player1Name={game.player1Name}
          player2Name={game.player2Name}
          player1Score={game.player1Score}
          player2Score={game.player2Score}
          currentPlayer={game.currentPlayer}
          tilesRemaining={game.tileBag.length}
          isGameOver={game.isGameOver}
        />

        {showShareLink && !game.isGameOver && (
          <Card className="p-3 w-full max-w-[min(95vw,560px)]">
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={`${window.location.origin}/join/${gameId}`}
                className="text-xs flex-1"
                data-testid="input-share-link"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyLink}
                data-testid="button-copy-link"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">Share this link with a friend to play together</p>
          </Card>
        )}

        {!game.isGameOver && (
          <div className="text-sm font-semibold text-primary" data-testid="text-current-turn">
            {isWaitingForAI ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {game.player2Name} is thinking...
              </span>
            ) : isWaitingForOpponent ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Waiting for {currentPlayerName}...
              </span>
            ) : (
              `${currentPlayerName}'s turn`
            )}
          </div>
        )}

        {game.isGameOver && (
          <Card className="p-4 text-center w-full max-w-[min(95vw,560px)]">
            <div className="text-lg font-bold text-foreground mb-1" data-testid="text-game-over">
              Game Over!
            </div>
            <div className="text-sm text-muted-foreground">
              {game.player1Score > game.player2Score
                ? `${game.player1Name} wins!`
                : game.player2Score > game.player1Score
                  ? `${game.player2Name} wins!`
                  : "It's a tie!"}
            </div>
            <Button
              className="mt-3"
              size="sm"
              onClick={() => setShowNewGame(true)}
              data-testid="button-play-again"
            >
              <RotateCcw className="w-4 h-4 mr-1.5" />
              Play Again
            </Button>
          </Card>
        )}

        <GameBoard
          board={game.board}
          pendingTiles={pendingTiles}
          selectedCell={null}
          invalidCells={invalidCells}
          lastMove={game.lastMove || null}
          onCellClick={handleCellClick}
          bonusUsage={game.bonusUsage || {}}
        />

        <div className="w-full max-w-[min(95vw,560px)] flex flex-col gap-3">
          <TileRack
            tiles={currentRack}
            selectedIndex={selectedRackIndex}
            onSelect={setSelectedRackIndex}
            disabled={game.isGameOver || !isMyTurn}
            usedIndices={usedRackIndices}
          />

          <GameControls
            onSubmit={handleSubmit}
            onRecall={handleRecall}
            onShuffle={handleShuffle}
            onPass={() => passTurnMutation.mutate()}
            onResign={() => resignMutation.mutate()}
            hasPendingTiles={pendingTiles.length > 0}
            isSubmitting={playMoveMutation.isPending}
            isGameOver={game.isGameOver}
            disabled={!isMyTurn}
          />
        </div>

        {wordHistory.length > 0 && (
          <Card className="w-full max-w-[min(95vw,560px)] p-3">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Word History
            </div>
            <WordHistory history={wordHistory} />
          </Card>
        )}
      </main>

      <NewGameDialog
        open={showNewGame}
        onOpenChange={setShowNewGame}
        onCreateGame={(opts) => createGameMutation.mutate(opts)}
        isCreating={createGameMutation.isPending}
      />
    </div>
  );
}
