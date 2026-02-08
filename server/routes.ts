import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { validateAndScoreMove, updateBonusUsage } from "./gameEngine";
import { generateAIMove } from "./aiEngine";
import { loadDictionary, isValidWord } from "./dictionary";
import { drawTiles } from "@shared/schema";
import { setupWebSocket, broadcastGameUpdate } from "./websocket";
import type { PlacedTile, GameMode, AIDifficulty, WordHistoryEntry } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  loadDictionary();
  setupWebSocket(httpServer);

  app.get("/api/games", async (_req, res) => {
    try {
      const games = await storage.getGames();
      res.json(games);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch games" });
    }
  });

  app.get("/api/games/:id", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });

      const token = req.query.token as string | undefined;

      if (game.gameMode === "online") {
        const playerNum = token === game.player1Token ? 1 : token === game.player2Token ? 2 : 0;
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

  app.post("/api/games", async (req, res) => {
    try {
      const { player1Name, player2Name, gameMode, aiDifficulty } = req.body;
      const mode = (gameMode || "local") as GameMode;

      const game = await storage.createGame({
        player1Name: player1Name || "Player 1",
        player2Name: mode === "ai" ? (aiDifficulty === "hard" ? "HAL 9000" : aiDifficulty === "medium" ? "WordBot" : "Rookie Bot") : (player2Name || "Player 2"),
        gameMode: mode,
        aiDifficulty: mode === "ai" ? (aiDifficulty || "medium") as AIDifficulty : undefined,
      });

      if (mode === "online") {
        res.json({
          game: { ...game, player2Rack: game.player2Rack.map(() => "?"), tileBag: game.tileBag.map(() => "?") },
          player1Token: game.player1Token,
          player2Token: game.player2Token,
        });
      } else {
        res.json(game);
      }
    } catch (err) {
      res.status(500).json({ message: "Failed to create game" });
    }
  });

  app.post("/api/games/:id/join", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.gameMode !== "online") return res.status(400).json({ message: "Not an online game" });

      const { name, token } = req.body;

      if (token === game.player1Token) {
        return res.json({ playerNum: 1, token: game.player1Token });
      }
      if (token === game.player2Token) {
        if (name && name !== game.player2Name) {
          await storage.updateGame(game.id, { player2Name: name });
        }
        return res.json({ playerNum: 2, token: game.player2Token });
      }

      if (name) {
        await storage.updateGame(game.id, { player2Name: name });
      }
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

      if (game.gameMode === "online") {
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        if (token !== expectedToken) {
          return res.status(403).json({ message: "Not your turn" });
        }
      }

      const { tiles } = req.body as { tiles: PlacedTile[] };
      if (!tiles || !Array.isArray(tiles) || tiles.length === 0) {
        return res.status(400).json({ message: "No tiles provided" });
      }

      const currentRack = game.currentPlayer === 1 ? game.player1Rack : game.player2Rack;
      const result = validateAndScoreMove(game.board, tiles, currentRack, game.currentPlayer, game.bonusUsage || {});
      if (!result.valid) {
        return res.status(400).json({ message: result.error || "Invalid move" });
      }

      const newBoard = game.board.map(row => row.map(cell => ({ ...cell })));
      tiles.forEach(t => {
        newBoard[t.row][t.col] = {
          ...newBoard[t.row][t.col],
          letter: t.letter,
          owner: game.currentPlayer,
        };
      });

      const newBonusUsage = updateBonusUsage(game.bonusUsage || {}, game.board, tiles, game.currentPlayer);

      const usedIndices = new Set<number>();
      const rackCopy = [...currentRack];
      tiles.forEach(t => {
        const idx = rackCopy.findIndex((letter, i) => letter === t.letter && !usedIndices.has(i));
        if (idx >= 0) usedIndices.add(idx);
      });
      const remainingRack = rackCopy.filter((_, i) => !usedIndices.has(i));
      const tilesNeeded = 7 - remainingRack.length;
      const { drawn, remaining: newBag } = drawTiles(game.tileBag, tilesNeeded);
      const newRack = [...remainingRack, ...drawn];

      const newScore = (game.currentPlayer === 1 ? game.player1Score : game.player2Score) + result.totalScore;
      const isGameOver = newBag.length === 0 && newRack.length === 0;

      const currentPlayerName = game.currentPlayer === 1 ? game.player1Name : game.player2Name;
      const newHistoryEntry: WordHistoryEntry = {
        player: game.currentPlayer,
        playerName: currentPlayerName,
        words: result.words.map(w => w.word),
        score: result.totalScore,
        turnNumber: (game.wordHistory || []).length + 1,
      };

      const updateData: any = {
        board: newBoard,
        tileBag: newBag,
        currentPlayer: game.currentPlayer === 1 ? 2 : 1,
        turnCount: game.turnCount + 1,
        lastMove: tiles,
        isGameOver,
        bonusUsage: newBonusUsage,
        wordHistory: [...(game.wordHistory || []), newHistoryEntry],
      };

      if (game.currentPlayer === 1) {
        updateData.player1Rack = newRack;
        updateData.player1Score = newScore;
      } else {
        updateData.player2Rack = newRack;
        updateData.player2Score = newScore;
      }

      let updatedGame = await storage.updateGame(game.id, updateData);

      const responseData = {
        game: updatedGame,
        words: result.words.map(w => ({ word: w.word, score: w.score })),
        totalScore: result.totalScore,
      };

      if (game.gameMode === "online") {
        broadcastGameUpdate(game.id, { action: "move" });
      }

      res.json(responseData);

      if (game.gameMode === "ai" && !isGameOver && updateData.currentPlayer === 2) {
        setTimeout(async () => {
          try {
            await processAIMove(updatedGame.id);
          } catch (err) {
            console.error("AI move error:", err);
          }
        }, 1000 + Math.random() * 1500);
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

      if (game.gameMode === "online") {
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        if (token !== expectedToken) {
          return res.status(403).json({ message: "Not your turn" });
        }
      }

      const updatedGame = await storage.updateGame(game.id, {
        currentPlayer: game.currentPlayer === 1 ? 2 : 1,
        turnCount: game.turnCount + 1,
      });

      if (game.gameMode === "online") {
        broadcastGameUpdate(game.id, { action: "pass" });
      }

      res.json(updatedGame);

      if (game.gameMode === "ai" && game.currentPlayer === 1) {
        setTimeout(async () => {
          try {
            await processAIMove(updatedGame.id);
          } catch (err) {
            console.error("AI move error:", err);
          }
        }, 1000 + Math.random() * 1500);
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

      if (game.gameMode === "online") {
        const token = req.body.token;
        const expectedToken = game.currentPlayer === 1 ? game.player1Token : game.player2Token;
        if (token !== expectedToken) {
          return res.status(403).json({ message: "Not your turn" });
        }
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
      });

      if (game.gameMode === "online") {
        broadcastGameUpdate(game.id, { action: "swap" });
      }

      res.json(updatedGame);

      if (game.gameMode === "ai" && game.currentPlayer === 1) {
        setTimeout(async () => {
          try {
            await processAIMove(updatedGame.id);
          } catch (err) {
            console.error("AI move error:", err);
          }
        }, 1000 + Math.random() * 1500);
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

      const updatedGame = await storage.updateGame(game.id, {
        isGameOver: true,
      });

      if (game.gameMode === "online") {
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

  if (!aiTiles) {
    await storage.updateGame(game.id, {
      currentPlayer: 1,
      turnCount: game.turnCount + 1,
    });
    broadcastGameUpdate(game.id, { action: "ai_pass" });
    return;
  }

  const result = validateAndScoreMove(game.board, aiTiles, game.player2Rack, 2, game.bonusUsage || {});
  if (!result.valid) {
    await storage.updateGame(game.id, {
      currentPlayer: 1,
      turnCount: game.turnCount + 1,
    });
    broadcastGameUpdate(game.id, { action: "ai_pass" });
    return;
  }

  const newBoard = game.board.map(row => row.map(cell => ({ ...cell })));
  aiTiles.forEach(t => {
    newBoard[t.row][t.col] = {
      ...newBoard[t.row][t.col],
      letter: t.letter,
      owner: 2,
    };
  });

  const newBonusUsage = updateBonusUsage(game.bonusUsage || {}, game.board, aiTiles, 2);

  const usedIndices = new Set<number>();
  const rackCopy = [...game.player2Rack];
  aiTiles.forEach(t => {
    const idx = rackCopy.findIndex((letter, i) => letter === t.letter && !usedIndices.has(i));
    if (idx >= 0) usedIndices.add(idx);
  });
  const remainingRack = rackCopy.filter((_, i) => !usedIndices.has(i));
  const tilesNeeded = 7 - remainingRack.length;
  const { drawn, remaining: newBag } = drawTiles(game.tileBag, tilesNeeded);
  const newRack = [...remainingRack, ...drawn];

  const newScore = game.player2Score + result.totalScore;
  const isGameOver = newBag.length === 0 && newRack.length === 0;

  const historyEntry: WordHistoryEntry = {
    player: 2,
    playerName: game.player2Name,
    words: result.words.map(w => w.word),
    score: result.totalScore,
    turnNumber: (game.wordHistory || []).length + 1,
  };

  await storage.updateGame(game.id, {
    board: newBoard,
    tileBag: newBag,
    player2Rack: newRack,
    player2Score: newScore,
    currentPlayer: 1,
    turnCount: game.turnCount + 1,
    lastMove: aiTiles,
    isGameOver,
    bonusUsage: newBonusUsage,
    wordHistory: [...(game.wordHistory || []), historyEntry],
  });

  broadcastGameUpdate(game.id, { action: "ai_move" });
}
