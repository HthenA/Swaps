import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useLocation } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Game, PlacedTile, WordHistoryEntry } from "@shared/schema";
import { GameBoard } from "@/components/GameBoard";
import { TileRack } from "@/components/TileRack";
import { ScorePanel } from "@/components/ScorePanel";
import { GameControls } from "@/components/GameControls";
import { WordHistory } from "@/components/WordHistory";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { PendingTile } from "@/lib/gameLogic";
import { validatePlacement, getFormedWords, calculateScore } from "@/lib/gameLogic";
import { useGameWebSocket } from "@/lib/useWebSocket";
import { Loader2, Copy, Check, AlertTriangle, Home, RotateCcw } from "lucide-react";
import { LetterAvatar } from "@/pages/HomePage";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";

export default function GamePage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const params = useParams<{ id?: string }>();
  const [, setLocation] = useLocation();
  const [showGameOverDialog, setShowGameOverDialog] = useState(false);
  const [gameId, setGameId] = useState<string | null>(params.id || null);
  const [selectedRackIndex, setSelectedRackIndex] = useState<number | null>(null);
  const [pendingTiles, setPendingTiles] = useState<PendingTile[]>([]);
  const [invalidCells, setInvalidCells] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const [swapMode, setSwapMode] = useState(false);
  const [swapSelected, setSwapSelected] = useState<Set<number>>(new Set());
  const [animatingCells, setAnimatingCells] = useState<Record<string, number>>({});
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

  const lastAnimatedTurnRef = useRef<number>(0);

  useEffect(() => {
    if (!game) return;
    const turnCount = game.turnCount;
    if (turnCount <= lastSeenTurnRef.current) return;

    const hasOpponentMove = lastSeenTurnRef.current > 0 && game.lastMove && game.lastMove.length > 0;
    const multi = game.gameMode === "online" || game.gameMode === "match";
    const myNum = multi
      ? ((game as any).playerNum || Number(storedPlayerNum) || 0)
      : game.gameMode === "ai" ? 1 : game.currentPlayer;
    const isMyTurnNow = multi
      ? myNum === game.currentPlayer
      : game.gameMode === "ai"
        ? game.currentPlayer === 1
        : false;

    lastSeenTurnRef.current = turnCount;

    if (hasOpponentMove && isMyTurnNow && game.lastMove && lastAnimatedTurnRef.current < turnCount) {
      lastAnimatedTurnRef.current = turnCount;
      const sorted = [...game.lastMove].sort((a: PlacedTile, b: PlacedTile) =>
        a.row !== b.row ? a.row - b.row : a.col - b.col
      );
      const staggered: Record<string, number> = {};
      sorted.forEach((t: PlacedTile, i: number) => {
        staggered[`${t.row},${t.col}`] = i * 150;
      });
      setAnimatingCells(staggered);
      const totalDuration = sorted.length * 150 + 2500;
      setTimeout(() => setAnimatingCells({}), totalDuration);
    }
  }, [game?.turnCount, game?.lastMove, game?.currentPlayer]);

  const onWsUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: gameQueryKey });
  }, [gameId, playerToken]);

  useGameWebSocket(
    (game?.gameMode === "online" || game?.gameMode === "match") ? gameId : null,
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

  const playAgainAIMutation = useMutation({
    mutationFn: async () => {
      const difficulty = game?.aiDifficulty || "medium";
      const res = await apiRequest("POST", "/api/games", { gameMode: "ai", aiDifficulty: difficulty });
      return res.json();
    },
    onSuccess: (data: any) => {
      const newGame = data.game || data;
      const newId = newGame.id;
      queryClient.invalidateQueries({ queryKey: ["/api/user/games/active"] });
      setShowGameOverDialog(false);
      setLocation(`/game/${newId}`);
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const isMultiplayer = game?.gameMode === "online" || game?.gameMode === "match";
  const isMatchInviteForMe = !!game && game.gameMode === "match" && game.pendingInvite && !!user && game.player2UserId === user.id;
  const isWaitingForInviteResponse = !!game && game.gameMode === "match" && game.pendingInvite && !!user && game.player1UserId === user.id;
  const isMatchAwaitingOpponentAssign = !!game && game.gameMode === "match" && !game.player2UserId && !game.pendingInvite && !!user && game.player1UserId === user.id;

  const respondInviteMutation = useMutation({
    mutationFn: async (accept: boolean) => {
      const res = await apiRequest("POST", `/api/games/${gameId}/respond-invite`, { accept });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.accepted) {
        if (data.player2Token && gameId) {
          localStorage.setItem(`game_token_${gameId}`, data.player2Token);
          localStorage.setItem(`game_player_${gameId}`, "2");
        }
        queryClient.invalidateQueries({ queryKey: gameQueryKey });
        toast({ title: "Game accepted!" });
      } else {
        toast({ title: "Invitation declined" });
        setLocation("/");
      }
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });

  const myPlayerNum = isMultiplayer
    ? ((game as any).playerNum || Number(storedPlayerNum) || 0)
    : game?.gameMode === "ai"
      ? 1
      : game?.currentPlayer || 1;

  const isMyTurn = isMultiplayer
    ? myPlayerNum === game?.currentPlayer
    : game?.gameMode === "ai"
      ? game?.currentPlayer === 1
      : true;

  const currentRack = game
    ? (isMultiplayer
        ? (myPlayerNum === 1 ? game.player1Rack : game.player2Rack)
        : game.player1Rack)
    : [];

  const usedRackIndices = new Set(pendingTiles.map(t => t.rackIndex));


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

    const blankSet = new Set<string>(
      pendingTiles.filter(t => t.isBlank).map(t => `${t.row},${t.col}`)
    );

    for (const fw of formedWords) {
      const isValid = checkedWords.get(fw.word) ?? false;
      const score = calculateScore(game.board, fw.tiles, game.currentPlayer, game.bonusUsage || {}, blankSet);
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

  const promptBlankLetter = useCallback((): string | null => {
    const input = window.prompt("This is a blank tile. Enter the letter it should represent (A-Z):");
    if (!input) return null;
    const letter = input.trim().toUpperCase();
    if (!/^[A-Z]$/.test(letter)) {
      toast({ title: "Invalid letter", description: "Please enter a single A-Z letter.", variant: "destructive" });
      return null;
    }
    return letter;
  }, [toast]);

  const handleCellClick = useCallback((row: number, col: number) => {
    if (!game || game.isGameOver || !isMyTurn || swapMode) return;

    const existingPendingIdx = pendingTiles.findIndex(t => t.row === row && t.col === col);
    if (existingPendingIdx >= 0) {
      setPendingTiles(prev => prev.filter((_, i) => i !== existingPendingIdx));
      setInvalidCells(new Set());
      return;
    }

    if (selectedRackIndex === null) return;

    const rackLetter = currentRack[selectedRackIndex];
    if (!rackLetter) return;

    let letter = rackLetter;
    let isBlank = false;
    if (rackLetter === "?") {
      const chosen = promptBlankLetter();
      if (!chosen) return;
      letter = chosen;
      isBlank = true;
    }

    setPendingTiles(prev => [...prev, { letter, row, col, rackIndex: selectedRackIndex, isBlank }]);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, [game, selectedRackIndex, currentRack, pendingTiles, isMyTurn, swapMode, promptBlankLetter]);

  const handleDrop = useCallback((row: number, col: number, dragData?: string) => {
    if (!game || game.isGameOver || !isMyTurn || swapMode) return;

    const alreadyPlaced = pendingTiles.some(t => t.row === row && t.col === col);
    if (alreadyPlaced) return;

    if (dragData?.startsWith("board:")) {
      const [, fromRow, fromCol] = dragData.split(":").map(Number);
      const tileIdx = pendingTiles.findIndex(t => t.row === fromRow && t.col === fromCol);
      if (tileIdx >= 0) {
        setPendingTiles(prev => prev.map((t, i) =>
          i === tileIdx ? { ...t, row, col } : t
        ));
        setInvalidCells(new Set());
      }
      return;
    }

    if (dragRackIndex === null) return;
    if (usedRackIndices.has(dragRackIndex)) return;

    const rackLetter = currentRack[dragRackIndex];
    if (!rackLetter) return;

    let letter = rackLetter;
    let isBlank = false;
    if (rackLetter === "?") {
      const chosen = promptBlankLetter();
      if (!chosen) {
        setDragRackIndex(null);
        return;
      }
      letter = chosen;
      isBlank = true;
    }

    setPendingTiles(prev => [...prev, { letter, row, col, rackIndex: dragRackIndex, isBlank }]);
    setDragRackIndex(null);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, [game, dragRackIndex, currentRack, pendingTiles, isMyTurn, swapMode, usedRackIndices, promptBlankLetter]);

  const handleRackReorder = useCallback((fromIndex: number, toIndex: number) => {
    if (!game) return;
    const rackKey = game.currentPlayer === 1 ? "player1Rack" : "player2Rack";
    const rack = [...(game.currentPlayer === 1 ? game.player1Rack : game.player2Rack)];
    const [moved] = rack.splice(fromIndex, 1);
    rack.splice(toIndex, 0, moved);
    const updatedPending = pendingTiles.map(t => {
      let newIdx = t.rackIndex;
      if (t.rackIndex === fromIndex) {
        newIdx = toIndex;
      } else if (fromIndex < toIndex) {
        if (t.rackIndex > fromIndex && t.rackIndex <= toIndex) newIdx = t.rackIndex - 1;
      } else {
        if (t.rackIndex >= toIndex && t.rackIndex < fromIndex) newIdx = t.rackIndex + 1;
      }
      return { ...t, rackIndex: newIdx };
    });
    setPendingTiles(updatedPending);
    if (selectedRackIndex !== null) {
      let newSelected = selectedRackIndex;
      if (selectedRackIndex === fromIndex) {
        newSelected = toIndex;
      } else if (fromIndex < toIndex) {
        if (selectedRackIndex > fromIndex && selectedRackIndex <= toIndex) newSelected = selectedRackIndex - 1;
      } else {
        if (selectedRackIndex >= toIndex && selectedRackIndex < fromIndex) newSelected = selectedRackIndex + 1;
      }
      setSelectedRackIndex(newSelected);
    }
    queryClient.setQueryData(gameQueryKey, { ...game, [rackKey]: rack });
  }, [game, gameQueryKey, pendingTiles, selectedRackIndex]);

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
      isBlank: t.isBlank,
    }));

    playMoveMutation.mutate(tiles);
  }, [game, pendingTiles, toast, playMoveMutation]);

  const handleRecall = useCallback(() => {
    setPendingTiles([]);
    setSelectedRackIndex(null);
    setInvalidCells(new Set());
  }, []);

  const handleRecallTile = useCallback((row: number, col: number) => {
    setPendingTiles(prev => prev.filter(t => !(t.row === row && t.col === col)));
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
    setLocation("/");
    return null;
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
  const isWaitingForOpponent = (game.gameMode === "online" || game.gameMode === "match") && !isMyTurn && !game.isGameOver;
  const showShareLink = game.gameMode === "online" && myPlayerNum === 1;

  const lastEntry = wordHistory.length > 0 ? wordHistory[wordHistory.length - 1] : null;
  const isLastTurnWarning = (game as any).finalTurnsLeft != null && !game.isGameOver;

  return (
    <div className="flex flex-col items-center min-h-screen bg-background">
      <header className="w-full flex items-center justify-between gap-2 px-3 py-2 border-b border-border">
        <h1 className="text-lg sm:text-xl font-black tracking-tight text-foreground">
          ReWord
        </h1>
        <div className="flex items-center gap-2">
          {game.gameMode === "ai" && (
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-md" data-testid="badge-mode">
              vs {game.aiDifficulty === "hard" ? "HAL 9000" : game.aiDifficulty === "easy" ? "Rookie Bot" : "WordBot"}
            </span>
          )}
          {(game.gameMode === "online" || game.gameMode === "match") && (
            <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-md" data-testid="badge-mode">
              Online
            </span>
          )}
          <Button
            data-testid="button-home"
            variant="outline"
            size="sm"
            onClick={() => setLocation("/")}
          >
            <Home className="w-4 h-4 mr-1" />
            Home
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

        {isMatchAwaitingOpponentAssign && !game.isGameOver && (
          <Card className="p-3 w-full max-w-[min(95vw,560px)] border-primary/30 bg-primary/5">
            <div className="text-sm font-semibold text-foreground mb-1">
              Play your first word
            </div>
            <p className="text-xs text-muted-foreground">
              Once you submit a word, we'll find a random opponent and invite them to play with you.
            </p>
          </Card>
        )}

        {isWaitingForInviteResponse && !game.isGameOver && (
          <Card className="p-3 w-full max-w-[min(95vw,560px)] border-primary/30 bg-primary/5">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground">
                  Waiting for {game.player2Name} to accept...
                </span>
                <span className="text-xs text-muted-foreground">
                  We invited them on your behalf. They can accept or decline.
                </span>
              </div>
            </div>
          </Card>
        )}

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

        {lastEntry && !game.isGameOver && (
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

        {pendingTiles.some(t => game.board[t.row][t.col].letter !== null) && !game.isGameOver && isMyTurn && (
          <div
            className="w-full max-w-[min(95vw,560px)] px-3 py-2 rounded-md bg-teal-50 dark:bg-teal-900/30 text-center text-xs flex items-center justify-center gap-2"
            data-testid="text-swap-hint"
          >
            <span className="text-teal-800 dark:text-teal-200">
              Swapping — you'll receive back:{" "}
              {pendingTiles
                .filter(t => game.board[t.row][t.col].letter !== null)
                .map(t => game.board[t.row][t.col].isBlank ? "★" : game.board[t.row][t.col].letter)
                .join(", ")}
            </span>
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
            <div className="flex justify-center gap-2 mt-3">
              {game.gameMode === "ai" && (
                <Button
                  size="sm"
                  onClick={() => playAgainAIMutation.mutate()}
                  disabled={playAgainAIMutation.isPending}
                  data-testid="button-play-again-ai-inline"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" />
                  Play Again
                </Button>
              )}
              <Button
                variant={game.gameMode === "ai" ? "outline" : "default"}
                size="sm"
                onClick={() => setLocation("/")}
                data-testid="button-play-again"
              >
                <Home className="w-4 h-4 mr-1.5" />
                Back to Home
              </Button>
            </div>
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
            onReorder={handleRackReorder}
            onRecallFromBoard={handleRecallTile}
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

        <Dialog open={isMatchInviteForMe} onOpenChange={() => {}}>
          <DialogContent className="sm:max-w-sm" data-testid="dialog-game-invitation">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <LetterAvatar name={game.player1Name} size="lg" />
                <span>Game invitation</span>
              </DialogTitle>
              <DialogDescription>
                <span className="font-semibold text-foreground">{game.player1Name}</span> wants to play with you.
                They've already played the first word.
                <br /><br />
                Accept the game?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-row gap-2 sm:gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => respondInviteMutation.mutate(false)}
                disabled={respondInviteMutation.isPending}
                data-testid="button-decline-invite"
              >
                Decline
              </Button>
              <Button
                className="flex-1"
                onClick={() => respondInviteMutation.mutate(true)}
                disabled={respondInviteMutation.isPending}
                data-testid="button-accept-invite"
              >
                Accept
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {wordHistory.length > 0 && (
          <Card className="w-full max-w-[min(95vw,560px)] p-3">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Word History
            </div>
            <WordHistory history={wordHistory} />
          </Card>
        )}
      </main>

    </div>
  );
}
