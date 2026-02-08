import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { eq } from "drizzle-orm";
import {
  games,
  type Game,
  type InsertGame,
  type GameMode,
  type AIDifficulty,
  createEmptyBoard,
  createTileBag,
  drawTiles,
  generateToken,
} from "@shared/schema";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = drizzle(pool);

export interface IStorage {
  createGame(options: {
    player1Name: string;
    player2Name: string;
    gameMode: GameMode;
    aiDifficulty?: AIDifficulty;
  }): Promise<Game>;
  getGame(id: string): Promise<Game | undefined>;
  getGames(): Promise<Game[]>;
  updateGame(id: string, data: Partial<InsertGame>): Promise<Game>;
}

export class DatabaseStorage implements IStorage {
  async createGame(options: {
    player1Name: string;
    player2Name: string;
    gameMode: GameMode;
    aiDifficulty?: AIDifficulty;
  }): Promise<Game> {
    const board = createEmptyBoard();
    const bag = createTileBag();
    const { drawn: p1Rack, remaining: bag1 } = drawTiles(bag, 7);
    const { drawn: p2Rack, remaining: bag2 } = drawTiles(bag1, 7);

    const p1Token = options.gameMode === "online" ? generateToken() : null;
    const p2Token = options.gameMode === "online" ? generateToken() : null;

    const [game] = await db
      .insert(games)
      .values({
        gameMode: options.gameMode,
        aiDifficulty: options.aiDifficulty || null,
        player1Name: options.player1Name,
        player2Name: options.player2Name,
        player1Token: p1Token,
        player2Token: p2Token,
        board,
        player1Rack: p1Rack,
        player2Rack: p2Rack,
        tileBag: bag2,
        player1Score: 0,
        player2Score: 0,
        currentPlayer: 1,
        turnCount: 0,
        isGameOver: false,
        lastMove: null,
        bonusUsage: {},
        wordHistory: [],
      })
      .returning();

    return game;
  }

  async getGame(id: string): Promise<Game | undefined> {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    return game;
  }

  async getGames(): Promise<Game[]> {
    return db.select().from(games).orderBy(games.createdAt);
  }

  async updateGame(id: string, data: Partial<InsertGame>): Promise<Game> {
    const [game] = await db
      .update(games)
      .set(data)
      .where(eq(games.id, id))
      .returning();
    return game;
  }
}

export const storage = new DatabaseStorage();
