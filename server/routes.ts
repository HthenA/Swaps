import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { validateAndScoreMove } from "./gameEngine";
import { loadDictionary, isValidWord } from "./dictionary";
import { drawTiles } from "@shared/schema";
import type { PlacedTile } from "@shared/schema";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  loadDictionary();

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
      res.json(game);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch game" });
    }
  });

  app.post("/api/games", async (req, res) => {
    try {
      const { player1Name, player2Name } = req.body;
      const game = await storage.createGame(
        player1Name || "Player 1",
        player2Name || "Player 2"
      );
      res.json(game);
    } catch (err) {
      res.status(500).json({ message: "Failed to create game" });
    }
  });

  app.post("/api/games/:id/move", async (req, res) => {
    try {
      const game = await storage.getGame(req.params.id);
      if (!game) return res.status(404).json({ message: "Game not found" });
      if (game.isGameOver) return res.status(400).json({ message: "Game is already over" });

      const { tiles } = req.body as { tiles: PlacedTile[] };
      if (!tiles || !Array.isArray(tiles) || tiles.length === 0) {
        return res.status(400).json({ message: "No tiles provided" });
      }

      const currentRackForValidation = game.currentPlayer === 1 ? game.player1Rack : game.player2Rack;
      const result = validateAndScoreMove(game.board, tiles, currentRackForValidation);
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

      const currentRack = game.currentPlayer === 1 ? [...game.player1Rack] : [...game.player2Rack];
      const usedIndices = new Set<number>();
      tiles.forEach(t => {
        const idx = currentRack.findIndex((letter, i) => letter === t.letter && !usedIndices.has(i));
        if (idx >= 0) usedIndices.add(idx);
      });
      const remainingRack = currentRack.filter((_, i) => !usedIndices.has(i));
      const tilesNeeded = 7 - remainingRack.length;
      const { drawn, remaining: newBag } = drawTiles(game.tileBag, tilesNeeded);
      const newRack = [...remainingRack, ...drawn];

      const newScore = (game.currentPlayer === 1 ? game.player1Score : game.player2Score) + result.totalScore;
      const isGameOver = newBag.length === 0 && newRack.length === 0;

      const updateData: any = {
        board: newBoard,
        tileBag: newBag,
        currentPlayer: game.currentPlayer === 1 ? 2 : 1,
        turnCount: game.turnCount + 1,
        lastMove: tiles,
        isGameOver,
      };

      if (game.currentPlayer === 1) {
        updateData.player1Rack = newRack;
        updateData.player1Score = newScore;
      } else {
        updateData.player2Rack = newRack;
        updateData.player2Score = newScore;
      }

      const updatedGame = await storage.updateGame(game.id, updateData);
      res.json({
        game: updatedGame,
        words: result.words.map(w => ({ word: w.word, score: w.score })),
        totalScore: result.totalScore,
      });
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

      const updatedGame = await storage.updateGame(game.id, {
        currentPlayer: game.currentPlayer === 1 ? 2 : 1,
        turnCount: game.turnCount + 1,
      });
      res.json(updatedGame);
    } catch (err) {
      res.status(500).json({ message: "Failed to pass turn" });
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
