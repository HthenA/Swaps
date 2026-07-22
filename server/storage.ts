import { eq, and, or, desc, isNull, ne, sql, isNotNull } from "drizzle-orm";
import { db } from "./db";
import {
  games,
  users,
  type Game,
  type InsertGame,
  type GameMode,
  type AIDifficulty,
  createEmptyBoard,
  createTileBag,
  drawTiles,
  generateToken,
} from "@shared/schema";

export { db };

export interface IStorage {
  createGame(options: {
    player1Name: string;
    player2Name: string;
    gameMode: GameMode;
    aiDifficulty?: AIDifficulty;
    player1UserId?: string;
    player2UserId?: string;
  }): Promise<Game>;
  getGame(id: string): Promise<Game | undefined>;
  updateGame(id: string, data: Partial<InsertGame>): Promise<Game>;
  getActiveGamesForUser(userId: string): Promise<Game[]>;
  getFinishedGamesForUser(userId: string): Promise<Game[]>;
  findWaitingMatchGame(excludeUserId: string): Promise<Game | undefined>;
  findRandomOpponentUserId(excludeUserId: string): Promise<{ id: string; username: string | null; firstName: string | null } | undefined>;
  deleteGame(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async createGame(options: {
    player1Name: string;
    player2Name: string;
    gameMode: GameMode;
    aiDifficulty?: AIDifficulty;
    player1UserId?: string;
    player2UserId?: string;
  }): Promise<Game> {
    const board = createEmptyBoard();
    const bag = createTileBag();
    const { drawn: p1Rack, remaining: bag1 } = drawTiles(bag, 7);
    const { drawn: p2Rack, remaining: bag2 } = drawTiles(bag1, 7);

    const needsTokens = options.gameMode === "online" || options.gameMode === "match";
    const p1Token = needsTokens ? generateToken() : null;
    const p2Token = needsTokens ? generateToken() : null;

    const [game] = await db
      .insert(games)
      .values({
        gameMode: options.gameMode,
        aiDifficulty: options.aiDifficulty || null,
        player1Name: options.player1Name,
        player2Name: options.player2Name,
        player1UserId: options.player1UserId || null,
        player2UserId: options.player2UserId || null,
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
        winnerUserId: null,
        winnerName: null,
      })
      .returning();

    return game;
  }

  async getGame(id: string): Promise<Game | undefined> {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    return game;
  }

  async updateGame(id: string, data: Partial<InsertGame>): Promise<Game> {
    const [game] = await db
      .update(games)
      .set(data)
      .where(eq(games.id, id))
      .returning();
    return game;
  }

  async getActiveGamesForUser(userId: string): Promise<Game[]> {
    return db
      .select()
      .from(games)
      .where(
        and(
          eq(games.isGameOver, false),
          or(
            eq(games.player1UserId, userId),
            eq(games.player2UserId, userId)
          )
        )
      )
      .orderBy(desc(games.createdAt));
  }

  async getFinishedGamesForUser(userId: string): Promise<Game[]> {
    return db
      .select()
      .from(games)
      .where(
        and(
          eq(games.isGameOver, true),
          or(
            eq(games.player1UserId, userId),
            eq(games.player2UserId, userId)
          )
        )
      )
      .orderBy(desc(games.createdAt));
  }

  async findRandomOpponentUserId(excludeUserId: string): Promise<{ id: string; username: string | null; firstName: string | null } | undefined> {
    const eligible = and(ne(users.id, excludeUserId), isNotNull(users.username));

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eligible);
    if (!count) return undefined;

    // Random OFFSET avoids sorting the whole table by random() on every call.
    const [u] = await db
      .select({ id: users.id, username: users.username, firstName: users.firstName })
      .from(users)
      .where(eligible)
      .limit(1)
      .offset(Math.floor(Math.random() * count));
    return u;
  }

  async deleteGame(id: string): Promise<void> {
    await db.delete(games).where(eq(games.id, id));
  }

  async findWaitingMatchGame(excludeUserId: string): Promise<Game | undefined> {
    const [game] = await db
      .select()
      .from(games)
      .where(
        and(
          eq(games.gameMode, "match"),
          eq(games.isGameOver, false),
          isNull(games.player2UserId),
          ne(games.player1UserId, excludeUserId)
        )
      )
      .orderBy(games.createdAt)
      .limit(1);
    return game;
  }
}

export const storage = new DatabaseStorage();
