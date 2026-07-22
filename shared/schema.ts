import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export * from "./models/auth";

export type GameMode = "online" | "ai" | "match";
export type AIDifficulty = "easy" | "medium" | "hard";

export const games = pgTable("games", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  gameMode: text("game_mode").notNull().default("online").$type<GameMode>(),
  aiDifficulty: text("ai_difficulty").$type<AIDifficulty>(),
  player1Name: text("player1_name").notNull().default("Player 1"),
  player2Name: text("player2_name").notNull().default("Player 2"),
  player1UserId: varchar("player1_user_id"),
  player2UserId: varchar("player2_user_id"),
  player1Token: text("player1_token"),
  player2Token: text("player2_token"),
  board: jsonb("board").notNull().$type<BoardCell[][]>(),
  player1Rack: jsonb("player1_rack").notNull().$type<string[]>(),
  player2Rack: jsonb("player2_rack").notNull().$type<string[]>(),
  tileBag: jsonb("tile_bag").notNull().$type<string[]>(),
  player1Score: integer("player1_score").notNull().default(0),
  player2Score: integer("player2_score").notNull().default(0),
  currentPlayer: integer("current_player").notNull().default(1),
  turnCount: integer("turn_count").notNull().default(0),
  consecutivePasses: integer("consecutive_passes").notNull().default(0),
  finalTurnsLeft: integer("final_turns_left"),
  isGameOver: boolean("is_game_over").notNull().default(false),
  pendingInvite: boolean("pending_invite").notNull().default(false),
  winnerUserId: varchar("winner_user_id"),
  winnerName: text("winner_name"),
  lastMove: jsonb("last_move").$type<PlacedTile[]>(),
  bonusUsage: jsonb("bonus_usage").notNull().$type<BonusUsageMap>().default({}),
  wordHistory: jsonb("word_history").notNull().$type<WordHistoryEntry[]>().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertGameSchema = createInsertSchema(games).omit({
  id: true,
  createdAt: true,
});

// Drizzle's own inferred insert type (rather than the zod-derived one above)
// so that jsonb columns like `board` keep their precise `$type<...>()` shape.
export type InsertGame = typeof games.$inferInsert;
export type Game = typeof games.$inferSelect;

export interface BoardCell {
  letter: string | null;
  bonus: BonusType;
  owner: number | null;
  isNew?: boolean;
  isBlank?: boolean;
}

export type BonusType = "none" | "dl" | "tl" | "dw" | "tw" | "star";

export interface PlacedTile {
  row: number;
  col: number;
  letter: string;
  isOverlay: boolean;
  isBlank?: boolean;
}

export interface WordResult {
  word: string;
  score: number;
  tiles: { row: number; col: number; letter: string }[];
}

export interface MoveResult {
  valid: boolean;
  words: WordResult[];
  totalScore: number;
  error?: string;
}

export interface WordHistoryEntry {
  player: number;
  playerName: string;
  words: string[];
  score: number;
  turnNumber: number;
}

export interface BonusUsageMap {
  [key: string]: { p1: boolean; p2: boolean };
}

export const BOARD_SIZE = 15;

export const TILE_POINTS: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1,
  J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1,
  S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10,
  "?": 0,
};

export const TILE_DISTRIBUTION: Record<string, number> = {
  E: 10,
  A: 7, I: 7,
  O: 6,
  N: 6, R: 6, T: 6,
  D: 4, L: 4, S: 4, U: 4,
  G: 3,
  B: 2, C: 2, F: 2, H: 2, M: 2, P: 2, V: 2, W: 2, Y: 2,
  J: 1, K: 1, Q: 1, X: 1, Z: 1,
  "?": 2,
};

export function computeRackPenalty(rack: string[]): number {
  return rack.reduce((sum, l) => sum + (TILE_POINTS[l] || 0), 0);
}

export function getBonusLayout(): BonusType[][] {
  const b: BonusType[][] = Array.from({ length: 15 }, () =>
    Array(15).fill("none")
  );
  const tw: [number, number][] = [[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14]];
  const dw: [number, number][] = [[1,1],[2,2],[3,3],[4,4],[1,13],[2,12],[3,11],[4,10],
    [13,1],[12,2],[11,3],[10,4],[13,13],[12,12],[11,11],[10,10]];
  const tl: [number, number][] = [[1,5],[1,9],[5,1],[5,5],[5,9],[5,13],
    [9,1],[9,5],[9,9],[9,13],[13,5],[13,9]];
  const dl: [number, number][] = [[0,3],[0,11],[2,6],[2,8],[3,0],[3,7],[3,14],
    [6,2],[6,6],[6,8],[6,12],[7,3],[7,11],
    [8,2],[8,6],[8,8],[8,12],[11,0],[11,7],[11,14],
    [12,6],[12,8],[14,3],[14,11]];

  tw.forEach(([r,c]) => b[r][c] = "tw");
  dw.forEach(([r,c]) => b[r][c] = "dw");
  tl.forEach(([r,c]) => b[r][c] = "tl");
  dl.forEach(([r,c]) => b[r][c] = "dl");
  b[7][7] = "star";
  return b;
}

export function createEmptyBoard(): BoardCell[][] {
  const bonuses = getBonusLayout();
  return bonuses.map(row =>
    row.map(bonus => ({ letter: null, bonus, owner: null }))
  );
}

export function createTileBag(): string[] {
  const bag: string[] = [];
  for (const [letter, count] of Object.entries(TILE_DISTRIBUTION)) {
    for (let i = 0; i < count; i++) {
      bag.push(letter);
    }
  }
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function drawTiles(bag: string[], count: number): { drawn: string[]; remaining: string[] } {
  const drawn = bag.slice(0, Math.min(count, bag.length));
  const remaining = bag.slice(drawn.length);
  return { drawn, remaining };
}

export function generateToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}
