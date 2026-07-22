import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { validateAndScoreMove, updateBonusUsage } from "./gameEngine";
import { generateAIMove } from "./aiEngine";
import { loadDictionary, isValidWord } from "./dictionary";
import { drawTiles, computeRackPenalty } from "@shared/schema";
import { setupWebSocket, broadcastGameUpdate } from "./websocket";
import { isAuthenticated } from "./replit_integrations/auth";
import { authStorage } from "./replit_integrations/auth";
import type { PlacedTile, GameMode, AIDifficulty, WordHistoryEntry, Game, BoardCell, MoveResult } from "@shared/schema";
import { users } from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { rateLimit } from "./rateLimit";
import { timingSafeEqual } from "crypto";

// Bearer tokens are compared here rather than with plain `===` to avoid a
// timing side-channel that could leak how many leading characters match.
function tokensMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  loadDictionary();
  setupWebSocket(httpServer);

  const createGameLimiter = rateLimit({ windowMs: 60_000, max: 20 });

  app.get("/api/user/games/active", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const games = await storage.getActiveGamesForUser(userId);
      const safeGames = games.map(g => ({
        ...g,
        player1Token: undefined,
        player2Token: undefined,
        player1Rack: g.player1UserId === userId ? g.player1Rack : g.player1Rack.map(() => "?"),
        player2Rack: g.player2UserId === userId ? g.player2Rack : g.player2Rack.map(() => "?"),
        tileBag: g.tileBag.map(() => "?"),
        playerNum: g.player1UserId === userId ? 1 : 2,
      }));
      res.json(safeGames);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch active games" });
    }
  });

  app.get("/api/user/games/history", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const games = await storage.getFinishedGamesForUser(userId);
      const safeGames = games.map(g => ({
        id: g.id,
        gameMode: g.gameMode,
        aiDifficulty: g.aiDifficulty,
        player1Name: g.player1Name,
        player2Name: g.player2Name,
        player1Score: g.player1Score,
        player2Score: g.player2Score,
        player1UserId: g.player1UserId,
        player2UserId: g.player2UserId,
        winnerUserId: g.winnerUserId,
        winnerName: g.winnerName,
        isGameOver: g.isGameOver,
        createdAt: g.createdAt,
        playerNum: g.player1UserId === userId ? 1 : 2,
      }));
      res.json(safeGames);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch game history" });
    }
  });

  app.post("/api/user/username", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { username } = req.body;
      if (!username || typeof username !== "string" || username.trim().length < 2 || username.trim().length > 20) {
        return res.status(400).json({ message: "Username must be 2-20 characters" });
      }
      const cleanUsername = username.trim();
      const [existing] = await db.select().from(users).where(eq(users.username, cleanUsername));
      if (existing && existing.id !== userId) {
        return res.status(409).json({ message: "Username already taken" });
      }
      const [updated] = await db.update(users).set({ username: cleanUsername, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
      res.json(updated);
    } catch (err) {
      res.status(500).json({ message: "Failed to update username" });
    }
  });

  app.get("/api/games/:id", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });

      const token = req.query.token as string | undefined;
      const userId = (req as any).user?.claims?.sub;

      if (game.gameMode === "online" || game.gameMode === "match") {
        const playerNum = tokensMatch(token, game.player1Token) ? 1
          : tokensMatch(token, game.player2Token) ? 2
          : userId === game.player1UserId ? 1
          : userId === game.player2UserId ? 2
          : 0;
        const maskedGame = {
          ...game,
          player1Token: undefined,
          player2Token: undefined,
          player1Rack: playerNum === 1 ? game.player1Rack : game.player1Rack.map(() => "?"),
          player2Rack: playerNum === 2 ? game.player2Rack : game.player2Rack.map(() => "?"),
          playerNum,
          tileBag: game.tileBag.map(() => "?"),
        };
        return res.json(maskedGame);
      }

      res.json(game);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch game" });
    }
  });

  app.post("/api/games", createGameLimiter, isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await authStorage.getUser(userId);
      const displayName = user?.username || user?.firstName || "Player";
      const { gameMode, aiDifficulty } = req.body;
      const mode = (gameMode || "online") as GameMode;

      const game = await storage.createGame({
        player1Name: displayName,
        player2Name: mode === "ai"
          ? (aiDifficulty === "hard" ? "HAL 9000" : aiDifficulty === "medium" ? "WordBot" : "Rookie Bot")
          : "Waiting...",
        gameMode: mode,
        aiDifficulty: mode === "ai" ? (aiDifficulty || "medium") as AIDifficulty : undefined,
        player1UserId: userId,
        player2UserId: mode === "ai" ? "ai" : undefined,
      });

      if (mode === "online" || mode === "match") {
        res.json({
          game: { ...game, player2Rack: game.player2Rack.map(() => "?"), tileBag: game.tileBag.map(() => "?"), playerNum: 1 },
          player1Token: game.player1Token,
        });
      } else {
        res.json(game);
      }
    } catch (err) {
      res.status(500).json({ message: "Failed to create game" });
    }
  });

  app.post("/api/games/match", createGameLimiter, isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await authStorage.getUser(userId);
      const displayName = user?.username || user?.firstName || "Player";

      // New flow: P1 always starts a fresh "match" game alone and plays the first
      // word. After the first move, the server picks a random opponent and sends
      // them an in-game invitation that they can accept or decline.
      const game = await storage.createGame({
        player1Name: displayName,
        player2Name: "Waiting...",
        gameMode: "match",
        player1UserId: userId,
      });
      res.json({
        game: {
          ...game,
          player2Rack: game.player2Rack.map(() => "?"),
          tileBag: game.tileBag.map(() => "?"),
          playerNum: 1,
        },
        player1Token: game.player1Token,
        matched: true,
      });
    } catch (err) {
      res.status(500).json({ message: "Failed to start match game" });
    }
  });

  app.post("/api/games/:id/respond-invite", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (!game.pendingInvite) return res.status(400).json({ message: "No pending invitation" });
      if (game.player2UserId !== userId) return res.status(403).json({ message: "Not your invitation" });

      const { accept } = req.body;
      if (accept) {
        const updated = await storage.updateGame(game.id, { pendingInvite: false });
        broadcastGameUpdate(game.id, { action: "invite_accepted" });
        return res.json({ accepted: true, game: updated, player2Token: updated.player2Token });
      } else {
        await storage.deleteGame(game.id);
        broadcastGameUpdate(game.id, { action: "invite_declined" });
        return res.json({ accepted: false });
      }
    } catch (err) {
      res.status(500).json({ message: "Failed to respond to invitation" });
    }
  });

  app.post("/api/games/:id/join", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.gameMode !== "online" && game.gameMode !== "match") {
        return res.status(400).json({ message: "Not a joinable game" });
      }

      const { name, token } = req.body;
      const userId = (req as any).user?.claims?.sub;

      if (tokensMatch(token, game.player1Token) || userId === game.player1UserId) {
        return res.json({ playerNum: 1, token: game.player1Token });
      }
      if (tokensMatch(token, game.player2Token) || userId === game.player2UserId) {
        const updates: any = {};
        if (name && name !== game.player2Name) updates.player2Name = name;
        if (userId && !game.player2UserId) updates.player2UserId = userId;
        if (Object.keys(updates).length > 0) await storage.updateGame(game.id, updates);
        return res.json({ playerNum: 2, token: game.player2Token });
      }

      const updates: any = { player2UserId: userId || null };
      if (name) updates.player2Name = name;
      await storage.updateGame(game.id, updates);
      return res.json({ playerNum: 2, token: game.player2Token });
    } catch (err) {
      res.status(500).json({ message: "Failed to join game" });
    }
  });

  app.post("/api/games/:id/move", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.isGameOver) return res.status(400).json({ message: "Game is already over" });

      const userId = (req as any).user?.claims?.sub;
      if (game.gameMode === "online" || game.gameMode === "match") {
        if (game.pendingInvite) {
          return res.status(403).json({ message: "Waiting for opponent to accept the invitation" });
        }
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        const expectedUserId = game.currentPlayer === 1 ? game.player1UserId : game.player2UserId;
        if (!tokensMatch(token, expectedToken) && userId !== expectedUserId) {
          return res.status(403).json({ message: "Not your turn" });
        }
      } else if (game.gameMode === "ai" && userId !== game.player1UserId) {
        return res.status(403).json({ message: "Not your game" });
      }

      const { tiles } = req.body as { tiles: PlacedTile[] };
      if (!tiles || !Array.isArray(tiles) || tiles.length === 0) {
        return res.status(400).json({ message: "No tiles provided" });
      }

      const { updateData, result, isGameOver } = applyMove(game, tiles, game.currentPlayer);
      if (!result.valid) {
        return res.status(400).json({ message: result.error || "Invalid move" });
      }

      // Match Me: after the very first move, pick a random opponent and send
      // them an invitation that they can accept or decline.
      if (
        game.gameMode === "match" &&
        game.currentPlayer === 1 &&
        game.turnCount === 0 &&
        !game.player2UserId
      ) {
        const opponent = await storage.findRandomOpponentUserId(game.player1UserId || "");
        if (opponent) {
          const opponentName = opponent.username || opponent.firstName || "Player";
          updateData.player2UserId = opponent.id;
          updateData.player2Name = opponentName;
          updateData.pendingInvite = true;
        }
      }

      const updatedGame = await storage.updateGame(game.id, updateData);

      const responseData = {
        game: updatedGame,
        words: result.words.map(w => ({ word: w.word, score: w.score })),
        totalScore: result.totalScore,
      };

      if (game.gameMode === "online" || game.gameMode === "match") {
        broadcastGameUpdate(game.id, { action: "move" });
      }

      res.json(responseData);

      if (game.gameMode === "ai" && !isGameOver && updateData.currentPlayer === 2) {
        scheduleAIMove(updatedGame.id);
      }
    } catch (err: any) {
      console.error("Move error:", err);
      res.status(500).json({ message: err.message || "Failed to process move" });
    }
  });

  app.post("/api/games/:id/pass", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.isGameOver) return res.status(400).json({ message: "Game is already over" });

      const userId = (req as any).user?.claims?.sub;
      if (game.gameMode === "online" || game.gameMode === "match") {
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        const expectedUserId = game.currentPlayer === 1 ? game.player1UserId : game.player2UserId;
        if (!tokensMatch(token, expectedToken) && userId !== expectedUserId) {
          return res.status(403).json({ message: "Not your turn" });
        }
      } else if (game.gameMode === "ai" && userId !== game.player1UserId) {
        return res.status(403).json({ message: "Not your game" });
      }

      const { updateData, isGameOver } = applyPass(game);
      const updatedGame = await storage.updateGame(game.id, updateData);

      if (game.gameMode === "online" || game.gameMode === "match") {
        broadcastGameUpdate(game.id, { action: "pass" });
      }

      res.json(updatedGame);

      if (!isGameOver && game.gameMode === "ai" && game.currentPlayer === 1) {
        scheduleAIMove(updatedGame.id);
      }
    } catch (err) {
      res.status(500).json({ message: "Failed to pass turn" });
    }
  });

  app.post("/api/games/:id/swap", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.isGameOver) return res.status(400).json({ message: "Game is already over" });

      const userId = (req as any).user?.claims?.sub;
      if (game.gameMode === "online" || game.gameMode === "match") {
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        const expectedUserId = game.currentPlayer === 1 ? game.player1UserId : game.player2UserId;
        if (!tokensMatch(token, expectedToken) && userId !== expectedUserId) {
          return res.status(403).json({ message: "Not your turn" });
        }
      } else if (game.gameMode === "ai" && userId !== game.player1UserId) {
        return res.status(403).json({ message: "Not your game" });
      }

      const { tileIndices } = req.body;
      if (!Array.isArray(tileIndices) || tileIndices.length === 0) {
        return res.status(400).json({ message: "Select at least one tile to swap" });
      }

      if (game.tileBag.length < tileIndices.length) {
        return res.status(400).json({ message: "Not enough tiles in the bag to swap" });
      }

      const rack = game.currentPlayer === 1 ? [...game.player1Rack] : [...game.player2Rack];
      const swappedLetters: string[] = [];
      for (const idx of tileIndices) {
        if (idx < 0 || idx >= rack.length) {
          return res.status(400).json({ message: "Invalid tile index" });
        }
        swappedLetters.push(rack[idx]);
      }

      const { drawn, remaining: newBag } = drawTiles(game.tileBag, tileIndices.length);
      const returnedBag = [...newBag, ...swappedLetters];

      const newRack = rack.filter((_, i) => !tileIndices.includes(i));
      newRack.push(...drawn);

      const rackKey = game.currentPlayer === 1 ? "player1Rack" : "player2Rack";
      const updatedGame = await storage.updateGame(game.id, {
        [rackKey]: newRack,
        tileBag: returnedBag,
        currentPlayer: game.currentPlayer === 1 ? 2 : 1,
        turnCount: game.turnCount + 1,
        consecutivePasses: 0,
      });

      if (game.gameMode === "online" || game.gameMode === "match") {
        broadcastGameUpdate(game.id, { action: "swap" });
      }

      res.json(updatedGame);

      if (game.gameMode === "ai" && game.currentPlayer === 1) {
        scheduleAIMove(updatedGame.id);
      }
    } catch (err) {
      res.status(500).json({ message: "Failed to swap tiles" });
    }
  });

  app.post("/api/games/:id/resign", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.isGameOver) return res.status(400).json({ message: "Game is already over" });

      const userId = (req as any).user?.claims?.sub;
      let resigningPlayer: 1 | 2;
      if (userId === game.player1UserId) resigningPlayer = 1;
      else if (userId === game.player2UserId) resigningPlayer = 2;
      else return res.status(403).json({ message: "Not your game" });

      const winnerNum = resigningPlayer === 1 ? 2 : 1;
      const winnerUserId = winnerNum === 1 ? game.player1UserId : game.player2UserId;
      const winnerName = winnerNum === 1 ? game.player1Name : game.player2Name;

      const updatedGame = await storage.updateGame(game.id, {
        isGameOver: true,
        winnerUserId,
        winnerName,
      });

      if (game.gameMode === "online" || game.gameMode === "match") {
        broadcastGameUpdate(game.id, { action: "resign" });
      }

      res.json(updatedGame);
    } catch (err) {
      res.status(500).json({ message: "Failed to resign" });
    }
  });

  app.get("/api/dictionary/check/:word", async (req, res) => {
    const word = req.params.word.toUpperCase();
    res.json({ word, valid: isValidWord(word) });
  });

  return httpServer;
}

function scheduleAIMove(gameId: string): void {
  setTimeout(async () => {
    try {
      await processAIMove(gameId);
    } catch (err) {
      console.error("AI move error:", err);
    }
  }, 1000 + Math.random() * 1500);
}

async function processAIMove(gameId: string): Promise<void> {
  const game = await storage.getGame(gameId);
  if (!game || game.isGameOver || game.currentPlayer !== 2) return;

  const aiTiles = generateAIMove(
    game.board,
    game.player2Rack,
    2,
    game.bonusUsage || {},
    game.aiDifficulty || "medium"
  );

  if (aiTiles) {
    const { updateData, result } = applyMove(game, aiTiles, 2);
    if (result.valid) {
      await storage.updateGame(game.id, updateData);
      broadcastGameUpdate(game.id, { action: "ai_move" });
      return;
    }
  }

  const { updateData } = applyPass(game);
  await storage.updateGame(game.id, updateData);
  broadcastGameUpdate(game.id, { action: "ai_pass" });
}

// Placing tiles from a rack onto the board, resolving the rack afterwards
// (consuming used tiles, returning any overlay-displaced letters, drawing
// replacements), and settling final scores are identical whether the move
// came from a human player or the AI — shared here so that logic only
// lives in one place.

function placeTilesOnBoard(board: BoardCell[][], tiles: PlacedTile[], player: number): BoardCell[][] {
  const newBoard = board.map(row => row.map(cell => ({ ...cell })));
  tiles.forEach(t => {
    newBoard[t.row][t.col] = {
      ...newBoard[t.row][t.col],
      letter: t.letter,
      owner: player,
      isBlank: t.isBlank ? true : newBoard[t.row][t.col].isBlank,
    };
  });
  return newBoard;
}

function resolveRackAfterTiles(rack: string[], tiles: PlacedTile[], board: BoardCell[][]): string[] {
  const usedIndices = new Set<number>();
  const rackCopy = [...rack];
  tiles.forEach(t => {
    // For blank tiles the rack holds "?" even though the placed letter is A-Z
    const needed = t.isBlank ? "?" : t.letter;
    const idx = rackCopy.findIndex((letter, i) => letter === needed && !usedIndices.has(i));
    if (idx >= 0) usedIndices.add(idx);
  });
  let remainingRack = rackCopy.filter((_, i) => !usedIndices.has(i));

  // Overlay swap: displaced letters return to the player's rack
  const displacedLetters = tiles
    .filter(t => board[t.row][t.col].letter !== null)
    .map(t => board[t.row][t.col].isBlank ? "?" : board[t.row][t.col].letter!);
  if (displacedLetters.length > 0) {
    remainingRack = [...remainingRack, ...displacedLetters];
  }

  return remainingRack;
}

// End-game countdown: when the bag first empties, give each player one more
// turn (2 turns total) before the game ends.
function advanceFinalTurns(current: number | null, bagJustEmptied: boolean): { finalTurnsLeft: number | null; ranOut: boolean } {
  if (current !== null) {
    const next = current - 1;
    return next <= 0 ? { finalTurnsLeft: 0, ranOut: true } : { finalTurnsLeft: next, ranOut: false };
  }
  return { finalTurnsLeft: bagJustEmptied ? 2 : null, ranOut: false };
}

function finalizeGameOver(
  game: Game,
  player1Score: number,
  player1Rack: string[],
  player2Score: number,
  player2Rack: string[]
) {
  const finalP1 = player1Score - computeRackPenalty(player1Rack);
  const finalP2 = player2Score - computeRackPenalty(player2Rack);
  const result: {
    player1Score: number;
    player2Score: number;
    winnerUserId?: string | null;
    winnerName?: string | null;
  } = { player1Score: finalP1, player2Score: finalP2 };

  if (finalP1 > finalP2) {
    result.winnerUserId = game.player1UserId;
    result.winnerName = game.player1Name;
  } else if (finalP2 > finalP1) {
    result.winnerUserId = game.player2UserId;
    result.winnerName = game.player2Name;
  }

  return result;
}

function applyMove(
  game: Game,
  tiles: PlacedTile[],
  player: number
): { updateData: any; result: MoveResult; isGameOver: boolean } {
  const currentRack = player === 1 ? game.player1Rack : game.player2Rack;
  const result = validateAndScoreMove(game.board, tiles, currentRack, player, game.bonusUsage || {});
  if (!result.valid) {
    return { updateData: null, result, isGameOver: false };
  }

  const newBoard = placeTilesOnBoard(game.board, tiles, player);
  const newBonusUsage = updateBonusUsage(game.bonusUsage || {}, game.board, tiles, player);

  const remainingRack = resolveRackAfterTiles(currentRack, tiles, game.board);
  const tilesNeeded = Math.max(0, 7 - remainingRack.length);
  const { drawn, remaining: newBag } = drawTiles(game.tileBag, tilesNeeded);
  const newRack = [...remainingRack, ...drawn];

  const newScore = (player === 1 ? game.player1Score : game.player2Score) + result.totalScore;

  const { finalTurnsLeft, ranOut } = advanceFinalTurns(game.finalTurnsLeft ?? null, newBag.length === 0);
  const isGameOver = ranOut;

  const playerName = player === 1 ? game.player1Name : game.player2Name;
  const historyEntry: WordHistoryEntry = {
    player,
    playerName,
    words: result.words.map(w => w.word),
    score: result.totalScore,
    turnNumber: (game.wordHistory || []).length + 1,
  };

  const updateData: any = {
    board: newBoard,
    tileBag: newBag,
    currentPlayer: player === 1 ? 2 : 1,
    turnCount: game.turnCount + 1,
    consecutivePasses: 0,
    lastMove: tiles,
    finalTurnsLeft,
    isGameOver,
    bonusUsage: newBonusUsage,
    wordHistory: [...(game.wordHistory || []), historyEntry],
  };

  if (player === 1) {
    updateData.player1Rack = newRack;
    updateData.player1Score = newScore;
  } else {
    updateData.player2Rack = newRack;
    updateData.player2Score = newScore;
  }

  if (isGameOver) {
    Object.assign(
      updateData,
      finalizeGameOver(
        game,
        updateData.player1Score ?? game.player1Score,
        updateData.player1Rack ?? game.player1Rack,
        updateData.player2Score ?? game.player2Score,
        updateData.player2Rack ?? game.player2Rack
      )
    );
  }

  return { updateData, result, isGameOver };
}

function applyPass(game: Game): { updateData: any; isGameOver: boolean } {
  const newConsecutivePasses = (game.consecutivePasses || 0) + 1;
  let isGameOver = newConsecutivePasses >= 2;
  let finalTurnsLeft: number | null = game.finalTurnsLeft ?? null;

  if (!isGameOver) {
    const advanced = advanceFinalTurns(finalTurnsLeft, false);
    finalTurnsLeft = advanced.finalTurnsLeft;
    if (advanced.ranOut) isGameOver = true;
  }

  const updateData: any = {
    currentPlayer: game.currentPlayer === 1 ? 2 : 1,
    turnCount: game.turnCount + 1,
    consecutivePasses: newConsecutivePasses,
    finalTurnsLeft,
  };

  if (isGameOver) {
    updateData.isGameOver = true;
    Object.assign(
      updateData,
      finalizeGameOver(game, game.player1Score, game.player1Rack, game.player2Score, game.player2Rack)
    );
  }

  return { updateData, isGameOver };
}
