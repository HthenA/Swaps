import { useState, useCallback, useEffect, useMemo, useRef } from "react";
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
import { validatePlacement, getFormedWords, calculateScore } from "@/lib/gameLogic";
import { useGameWebSocket } from "@/lib/useWebSocket";
import { Plus, RotateCcw, Copy, Check, Loader2, AlertTriangle, Eye } from "lucide-react";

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
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelected, setSwapSelected] = useState<Set<number>>(new Set());
  const [animatingCells, setAnimatingCells] = useState<Set<string>>(new Set());
  const [turnRevealed, setTurnRevealed] = useState(false);
  const lastSeenTurnRef = useRef<number>(0);
  const [dragRackIndex, setDragRackIndex] = useState<number | null>(null);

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

  useEffect(() => {
    if (!game) return;
    if (game.turnCount > lastSeenTurnRef.current) {
      if (lastSeenTurnRef.current > 0 && game.lastMove && game.lastMove.length > 0) {
        const cells = new Set(game.lastMove.map((t: PlacedTile) => `${t.row},${t.col}`));
        setAnimatingCells(cells);
        setTimeout(() => setAnimatingCells(new Set()), 2000);
      }
      lastSeenTurnRef.current = game.turnCount;
      setTurnRevealed(false);
    }
  }, [game?.turnCount]);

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
      lastSeenTurnRef.current = 0;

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

  const swapTilesMutation = useMutation({
    mutationFn: async (tileIndices: number[]) => {
      const body: any = { tileIndices };
      if (playerToken) body.token = playerToken;
      const res = await apiRequest("POST", `/api/games/${gameId}/swap`, body);
      return res.json() as Promise<Game>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameQueryKey });
      setSwapMode(false);
      setSwapSelected(new Set());
      setPendingTiles([]);
      toast({ title: "Tiles swapped", description: "Your tiles have been swapped." });
    },
    onError: (err: Error) => {
      toast({ title: "Swap failed", description: err.message, variant: "destructive" });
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

  const isLocalGame = game?.gameMode === "local";
  const needsTurnScreen = isLocalGame && !turnRevealed && game && !game.isGameOver && game.turnCount > 0;

  const { validWordCells, invalidWordCells, previewScore, wordValidities } = useMemo(() => {
    if (!game || pendingTiles.length === 0) {
      return { validWordCells: new Set<string>(), invalidWordCells: new Set<string>(), previewScore: null, wordValidities: [] };
    }

    const validation = validatePlacement(game.board, pendingTiles);
    if (!validation.valid) {
      return { validWordCells: new Set<string>(), invalidWordCells: new Set<string>(), previewScore: null, wordValidities: [] };
    }

    const formedWords = getFormedWords(game.board, pendingTiles);
    const validCells = new Set<string>();
    const invalidCellsSet = new Set<string>();
    let totalScore = 0;
    const validities: { word: string; valid: boolean | null }[] = [];

    for (const fw of formedWords) {
      validities.push({ word: fw.word, valid: null });
    }

    return { validWordCells: validCells, invalidWordCells: invalidCellsSet, previewScore: null, wordValidities: validities };
  }, [game, pendingTiles]);

  const [checkedWords, setCheckedWords] = useState<Map<string, boolean>>(new Map());
  const pendingKey = useMemo(() => pendingTiles.map(t => `${t.row},${t.col},${t.letter}`).join("|"), [pendingTiles]);

  useEffect(() => {
    if (!game || pendingTiles.length === 0) {
      setCheckedWords(new Map());
      return;
    }

    const validation = validatePlacement(game.board, pendingTiles);
    if (!validation.valid) {
      setCheckedWords(new Map());
      return;
    }

    const formedWords = getFormedWords(game.board, pendingTiles);
    if (formedWords.length === 0) {
      setCheckedWords(new Map());
      return;
    }

    const uniqueWords = Array.from(new Set(formedWords.map(fw => fw.word)));
    Promise.all(
      uniqueWords.map(async (word) => {
        try {
          const res = await fetch(`/api/dictionary/check/${word}`);
          const data = await res.json();
          return { word, valid: data.valid as boolean };
        } catch {
          return { word, valid: false };
        }
      })
    ).then((results) => {
      const map = new Map<string, boolean>();
      results.forEach(r => map.set(r.word, r.valid));
      setCheckedWords(map);
    });
  }, [pendingKey, game?.board]);

  const { computedValidCells, computedInvalidCells, computedPreviewScore } = useMemo(() => {
    if (!game || pendingTiles.length === 0 || checkedWords.size === 0) {
      return { computedValidCells: new Set<string>(), computedInvalidCells: new Set<string>(), computedPreviewScore: null };
    }

    const validation = validatePlacement(game.board, pendingTiles);
    if (!validation.valid) {
      return { computedValidCells: new Set<string>(), computedInvalidCells: new Set<string>(), computedPreviewScore: null };
    }

    const formedWords = getFormedWords(game.board, pendingTiles);
    const vCells = new Set<string>();
    const ivCells = new Set<string>();
    let total = 0;
    let allValid = true;

    for (const fw of formedWords) {
      const isValid = checkedWords.get(fw.word) ?? false;
      const score = calculateScore(game.board, fw.tiles, game.currentPlayer, game.bonusUsage || {});
      if (isValid) {
        total += score;
        fw.tiles.forEach(t => {
          if (pendingTiles.some(p => p.row === t.row && p.col === t.col)) {
            vCells.add(`${t.row},${t.col}`);
          }
        });
      } else {
        allValid = false;
        fw.tiles.forEach(t => {
          if (pendingTiles.some(p => p.row === t.row && p.col === t.col)) {
            ivCells.add(`${t.row},${t.col}`);
          }
        });
      }
    }

    const newTilesPlaced = pendingTiles.filter(t => game.board[t.row][t.col].letter === null).length;
    if (newTilesPlaced === 7) total += 50;

    return {
      computedValidCells: allValid ? vCells : new Set<string>(),
      computedInvalidCells: !allValid ? new Set(Array.from(vCells).concat(Array.from(ivCells))) : new Set<string>(),
      computedPreviewScore: allValid ? total : null,
    };
  }, [game, pendingTiles, checkedWords]);

  const handleCellClick = useCallback((row: number, col: number) => {
    if (!game || game.isGameOver || !isMyTurn || swapMode) return;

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
  }, [game, selectedRackIndex, currentRack, pendingTiles, isMyTurn, swapMode]);

  const handleDrop = useCallback((row: number, col: number) => {
    if (!game || game.isGameOver || !isMyTurn || swapMode || dragRackIndex === null) return;

    const alreadyPlaced = pendingTiles.some(t => t.row === row && t.col === col);
    if (alreadyPlaced) return;

    if (usedRackIndices.has(dragRackIndex)) return;

    const letter = currentRack[dragRackIndex];
    if (!letter) return;

    setPendingTiles(prev => [...prev, { letter, row, col, rackIndex: dragRackIndex }]);
    setDragRackIndex(null);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, [game, dragRackIndex, currentRack, pendingTiles, isMyTurn, swapMode, usedRackIndices]);

  const handleRackSelect = useCallback((index: number) => {
    if (swapMode) {
      setSwapSelected(prev => {
        const next = new Set(prev);
        if (next.has(index)) next.delete(index);
        else next.add(index);
        return next;
      });
      return;
    }
    setSelectedRackIndex(prev => prev === index ? null : index);
  }, [swapMode]);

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

  const handleSwapToggle = useCallback(() => {
    setSwapMode(prev => !prev);
    setSwapSelected(new Set());
    setPendingTiles([]);
    setSelectedRackIndex(null);
  }, []);

  const handleSwapConfirm = useCallback(() => {
    if (swapSelected.size === 0) return;
    swapTilesMutation.mutate(Array.from(swapSelected));
  }, [swapSelected, swapTilesMutation]);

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

  const lastEntry = wordHistory.length > 0 ? wordHistory[wordHistory.length - 1] : null;
  const isLastTurnWarning = game.tileBag.length === 0 && !game.isGameOver;

  if (needsTurnScreen) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 gap-6 bg-background">
        <Card className="p-6 max-w-md text-center">
          <div className="text-lg font-bold text-foreground mb-2">
            Pass the device
          </div>
          <div className="text-2xl font-black text-primary mb-4">
            {currentPlayerName}'s Turn
          </div>
          {lastEntry && (
            <div className="text-sm text-muted-foreground mb-4" data-testid="text-last-play-banner">
              {lastEntry.playerName} played{" "}
              <span className="font-bold text-foreground">{lastEntry.words.join(", ")}</span>
              {" "}for <span className="font-bold text-foreground">{lastEntry.score}</span> points
            </div>
          )}
          <Button
            onClick={() => setTurnRevealed(true)}
            size="lg"
            data-testid="button-reveal-tiles"
          >
            <Eye className="w-5 h-5 mr-2" />
            I'm {currentPlayerName} - Show My Tiles
          </Button>
        </Card>
      </div>
    );
  }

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

        {lastEntry && !game.isGameOver && !isLocalGame && (
          <div
            className="w-full max-w-[min(95vw,560px)] px-3 py-2 rounded-md bg-muted/50 text-center text-sm"
            data-testid="text-last-play-banner"
          >
            <span className="font-semibold text-foreground">{lastEntry.playerName}</span>
            {" "}played{" "}
            <span className="font-bold text-primary">{lastEntry.words.join(", ")}</span>
            {" "}for{" "}
            <span className="font-bold text-primary">{lastEntry.score} pts</span>
          </div>
        )}

        {isLastTurnWarning && (
          <div className="w-full max-w-[min(95vw,560px)] px-3 py-2 rounded-md bg-amber-100 dark:bg-amber-900/30 text-center text-sm flex items-center justify-center gap-2" data-testid="text-last-turn-warning">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-amber-800 dark:text-amber-200 font-medium">
              Tile bag is empty — final turns!
            </span>
          </div>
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
          onDrop={handleDrop}
          bonusUsage={game.bonusUsage || {}}
          validWordCells={computedValidCells}
          invalidWordCells={computedInvalidCells}
          animatingCells={animatingCells}
        />

        <div className="w-full max-w-[min(95vw,560px)] flex flex-col gap-3">
          <TileRack
            tiles={currentRack}
            selectedIndex={swapMode ? null : selectedRackIndex}
            onSelect={handleRackSelect}
            disabled={game.isGameOver || !isMyTurn}
            usedIndices={usedRackIndices}
            swapMode={swapMode}
            swapSelected={swapSelected}
            onDragStart={setDragRackIndex}
          />

          <GameControls
            onSubmit={handleSubmit}
            onRecall={handleRecall}
            onShuffle={handleShuffle}
            onPass={() => passTurnMutation.mutate()}
            onResign={() => resignMutation.mutate()}
            onSwapToggle={handleSwapToggle}
            onSwapConfirm={handleSwapConfirm}
            hasPendingTiles={pendingTiles.length > 0}
            isSubmitting={playMoveMutation.isPending}
            isGameOver={game.isGameOver}
            disabled={!isMyTurn}
            swapMode={swapMode}
            hasSwapSelection={swapSelected.size > 0}
            canSwap={game.tileBag.length > 0}
            previewScore={computedPreviewScore}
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
