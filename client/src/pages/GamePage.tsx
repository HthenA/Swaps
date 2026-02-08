import { useState, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Game, PlacedTile } from "@shared/schema";
import { GameBoard } from "@/components/GameBoard";
import { TileRack } from "@/components/TileRack";
import { ScorePanel } from "@/components/ScorePanel";
import { GameControls } from "@/components/GameControls";
import { WordHistory } from "@/components/WordHistory";
import { NewGameDialog } from "@/components/NewGameDialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { PendingTile } from "@/lib/gameLogic";
import { validatePlacement } from "@/lib/gameLogic";
import { Plus, RotateCcw } from "lucide-react";

interface WordEntry {
  player: number;
  playerName: string;
  words: string[];
  score: number;
  turnNumber: number;
}

export default function GamePage() {
  const { toast } = useToast();
  const [gameId, setGameId] = useState<string | null>(null);
  const [showNewGame, setShowNewGame] = useState(false);
  const [selectedRackIndex, setSelectedRackIndex] = useState<number | null>(null);
  const [pendingTiles, setPendingTiles] = useState<PendingTile[]>([]);
  const [invalidCells, setInvalidCells] = useState<Set<string>>(new Set());
  const [wordHistory, setWordHistory] = useState<WordEntry[]>([]);

  const { data: games } = useQuery<Game[]>({
    queryKey: ["/api/games"],
  });

  const { data: game, isLoading: gameLoading } = useQuery<Game>({
    queryKey: ["/api/games", gameId],
    enabled: !!gameId,
  });

  useEffect(() => {
    if (games && games.length > 0 && !gameId) {
      const active = games.find(g => !g.isGameOver);
      if (active) setGameId(active.id);
    }
  }, [games, gameId]);

  const createGameMutation = useMutation({
    mutationFn: async ({ player1, player2 }: { player1: string; player2: string }) => {
      const res = await apiRequest("POST", "/api/games", {
        player1Name: player1,
        player2Name: player2,
      });
      return res.json() as Promise<Game>;
    },
    onSuccess: (newGame) => {
      setGameId(newGame.id);
      setShowNewGame(false);
      setPendingTiles([]);
      setWordHistory([]);
      queryClient.invalidateQueries({ queryKey: ["/api/games"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error creating game", description: err.message, variant: "destructive" });
    },
  });

  const playMoveMutation = useMutation({
    mutationFn: async (tiles: PlacedTile[]) => {
      const res = await apiRequest("POST", `/api/games/${gameId}/move`, { tiles });
      return res.json() as Promise<{ game: Game; words: { word: string; score: number }[]; totalScore: number }>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/games", gameId] });
      setPendingTiles([]);
      setSelectedRackIndex(null);
      setInvalidCells(new Set());

      const prevPlayer = game?.currentPlayer || 1;
      const playerName = prevPlayer === 1 ? game?.player1Name : game?.player2Name;
      setWordHistory(prev => [
        ...prev,
        {
          player: prevPlayer,
          playerName: playerName || `Player ${prevPlayer}`,
          words: data.words.map(w => w.word),
          score: data.totalScore,
          turnNumber: prev.length + 1,
        },
      ]);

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
      const res = await apiRequest("POST", `/api/games/${gameId}/pass`);
      return res.json() as Promise<Game>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/games", gameId] });
      setPendingTiles([]);
      setSelectedRackIndex(null);
    },
  });

  const resignMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/games/${gameId}/resign`);
      return res.json() as Promise<Game>;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/games", gameId] });
      setPendingTiles([]);
      toast({
        title: "Game Over",
        description: `${data.currentPlayer === 1 ? data.player1Name : data.player2Name} resigned.`,
      });
    },
  });

  const currentRack = game
    ? game.currentPlayer === 1 ? game.player1Rack : game.player2Rack
    : [];

  const usedRackIndices = new Set(pendingTiles.map(t => t.rackIndex));

  const handleCellClick = useCallback((row: number, col: number) => {
    if (!game || game.isGameOver) return;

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
  }, [game, selectedRackIndex, currentRack, pendingTiles]);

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
    queryClient.setQueryData(["/api/games", gameId], {
      ...game,
      ...(game.currentPlayer === 1 ? { player1Rack: rack } : { player2Rack: rack }),
    });
  }, [game, gameId]);

  if (!game && !gameLoading && (!games || games.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 gap-6">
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
          onCreateGame={(p1, p2) => createGameMutation.mutate({ player1: p1, player2: p2 })}
          isCreating={createGameMutation.isPending}
        />
      </div>
    );
  }

  if (gameLoading || !game) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-muted-foreground">Loading game...</div>
      </div>
    );
  }

  const currentPlayerName = game.currentPlayer === 1 ? game.player1Name : game.player2Name;

  return (
    <div className="flex flex-col items-center min-h-screen bg-background">
      <header className="w-full flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-foreground">
          OverWord
        </h1>
        <div className="flex items-center gap-2">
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

        {!game.isGameOver && (
          <div className="text-sm font-semibold text-primary" data-testid="text-current-turn">
            {currentPlayerName}'s turn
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
        />

        <div className="w-full max-w-[min(95vw,560px)] flex flex-col gap-3">
          <TileRack
            tiles={currentRack}
            selectedIndex={selectedRackIndex}
            onSelect={setSelectedRackIndex}
            disabled={game.isGameOver}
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
        onCreateGame={(p1, p2) => createGameMutation.mutate({ player1: p1, player2: p2 })}
        isCreating={createGameMutation.isPending}
      />
    </div>
  );
}
