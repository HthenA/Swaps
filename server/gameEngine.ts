import type { BoardCell, PlacedTile, MoveResult, WordResult, BonusUsageMap } from "@shared/schema";
import { BOARD_SIZE, TILE_POINTS } from "@shared/schema";
import { isValidWord } from "./dictionary";

export function validateAndScoreMove(
  board: BoardCell[][],
  placedTiles: PlacedTile[],
  playerRack: string[],
  currentPlayer: number,
  bonusUsage: BonusUsageMap
): MoveResult {
  if (placedTiles.length === 0) {
    return { valid: false, words: [], totalScore: 0, error: "No tiles placed" };
  }

  const rackCopy = [...playerRack];
  for (const tile of placedTiles) {
    const needed = tile.isBlank ? "?" : tile.letter;
    const idx = rackCopy.indexOf(needed);
    if (idx === -1) {
      return { valid: false, words: [], totalScore: 0, error: tile.isBlank
        ? `You don't have a blank tile in your rack`
        : `You don't have the letter "${tile.letter}" in your rack` };
    }
    rackCopy.splice(idx, 1);
  }

  for (const tile of placedTiles) {
    if (tile.row < 0 || tile.row >= BOARD_SIZE || tile.col < 0 || tile.col >= BOARD_SIZE) {
      return { valid: false, words: [], totalScore: 0, error: "Tile placement out of bounds" };
    }
    const existingLetter = board[tile.row][tile.col].letter;
    if (existingLetter !== null && existingLetter === tile.letter && !tile.isBlank) {
      return { valid: false, words: [], totalScore: 0, error: `Cannot place "${tile.letter}" over the same letter` };
    }
  }

  const isFirstMove = !board.some(row => row.some(cell => cell.letter !== null));

  if (isFirstMove) {
    const hitCenter = placedTiles.some(t => t.row === 7 && t.col === 7);
    if (!hitCenter) {
      return { valid: false, words: [], totalScore: 0, error: "First word must cross the center star" };
    }
    const hasOverlay = placedTiles.some(t => board[t.row][t.col].letter !== null);
    if (hasOverlay) {
      return { valid: false, words: [], totalScore: 0, error: "Cannot overlay on first move" };
    }
  }

  const rows = new Set(placedTiles.map(t => t.row));
  const cols = new Set(placedTiles.map(t => t.col));
  const isHorizontal = rows.size === 1;
  const isVertical = cols.size === 1;

  if (!isHorizontal && !isVertical) {
    return { valid: false, words: [], totalScore: 0, error: "Tiles must be placed in a single row or column" };
  }

  const tempBoard: (string | null)[][] = board.map(row => row.map(cell => cell.letter));
  placedTiles.forEach(t => {
    tempBoard[t.row][t.col] = t.letter;
  });

  if (isHorizontal && placedTiles.length > 1) {
    const row = placedTiles[0].row;
    const sortedCols = Array.from(cols).sort((a, b) => a - b);
    for (let c = sortedCols[0]; c <= sortedCols[sortedCols.length - 1]; c++) {
      if (!tempBoard[row][c]) {
        return { valid: false, words: [], totalScore: 0, error: "Tiles must be contiguous (no gaps)" };
      }
    }
  } else if (isVertical && placedTiles.length > 1) {
    const col = placedTiles[0].col;
    const sortedRows = Array.from(rows).sort((a, b) => a - b);
    for (let r = sortedRows[0]; r <= sortedRows[sortedRows.length - 1]; r++) {
      if (!tempBoard[r][col]) {
        return { valid: false, words: [], totalScore: 0, error: "Tiles must be contiguous (no gaps)" };
      }
    }
  }

  if (!isFirstMove) {
    const touchesExisting = placedTiles.some(t => {
      if (board[t.row][t.col].letter !== null) return true;
      const neighbors = [
        [t.row - 1, t.col], [t.row + 1, t.col],
        [t.row, t.col - 1], [t.row, t.col + 1],
      ];
      return neighbors.some(([r, c]) => {
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
        if (placedTiles.some(p => p.row === r && p.col === c)) return false;
        return board[r][c].letter !== null;
      });
    });
    if (!touchesExisting) {
      return { valid: false, words: [], totalScore: 0, error: "New tiles must connect to existing words" };
    }
  }

  const placedSet = new Set(placedTiles.map(t => `${t.row},${t.col}`));

  const blankSet = new Set<string>();
  placedTiles.forEach(t => { if (t.isBlank) blankSet.add(`${t.row},${t.col}`); });
  board.forEach((row, r) => row.forEach((cell, c) => { if (cell.isBlank) blankSet.add(`${r},${c}`); }));

  function getWord(startRow: number, startCol: number, dir: "h" | "v"): WordResult | null {
    let sr = startRow, sc = startCol;
    if (dir === "h") {
      while (sc > 0 && tempBoard[sr][sc - 1]) sc--;
      const tiles: { row: number; col: number; letter: string }[] = [];
      let c = sc;
      while (c < BOARD_SIZE && tempBoard[sr][c]) {
        tiles.push({ row: sr, col: c, letter: tempBoard[sr][c]! });
        c++;
      }
      if (tiles.length < 2) return null;
      const word = tiles.map(t => t.letter).join("");
      const score = calculateWordScore(board, tiles, placedSet, currentPlayer, bonusUsage, blankSet);
      return { word, score, tiles };
    } else {
      while (sr > 0 && tempBoard[sr - 1][sc]) sr--;
      const tiles: { row: number; col: number; letter: string }[] = [];
      let r = sr;
      while (r < BOARD_SIZE && tempBoard[r][sc]) {
        tiles.push({ row: r, col: sc, letter: tempBoard[r][sc]! });
        r++;
      }
      if (tiles.length < 2) return null;
      const word = tiles.map(t => t.letter).join("");
      const score = calculateWordScore(board, tiles, placedSet, currentPlayer, bonusUsage, blankSet);
      return { word, score, tiles };
    }
  }

  const words: WordResult[] = [];
  const seenWords = new Set<string>();

  function addWord(w: WordResult | null) {
    if (!w) return;
    const key = w.tiles.map(t => `${t.row},${t.col}`).join("|");
    if (!seenWords.has(key)) {
      seenWords.add(key);
      words.push(w);
    }
  }

  if (isHorizontal || placedTiles.length === 1) {
    addWord(getWord(placedTiles[0].row, placedTiles[0].col, "h"));
    placedTiles.forEach(t => addWord(getWord(t.row, t.col, "v")));
  }

  if (isVertical || placedTiles.length === 1) {
    addWord(getWord(placedTiles[0].row, placedTiles[0].col, "v"));
    if (isVertical) {
      placedTiles.forEach(t => addWord(getWord(t.row, t.col, "h")));
    }
  }

  if (words.length === 0) {
    return { valid: false, words: [], totalScore: 0, error: "No valid words formed" };
  }

  for (const w of words) {
    if (!isValidWord(w.word)) {
      return { valid: false, words: [], totalScore: 0, error: `"${w.word}" is not a valid word` };
    }
  }

  const totalScore = words.reduce((sum, w) => sum + w.score, 0);
  const newTilesPlaced = placedTiles.filter(t => board[t.row][t.col].letter === null).length;
  const bonus = newTilesPlaced === 7 ? 50 : 0;

  return { valid: true, words, totalScore: totalScore + bonus };
}

function canUseBonus(
  row: number,
  col: number,
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  bonus: string
): boolean {
  if (bonus === "none") return false;
  const key = `${row},${col}`;
  const usage = bonusUsage[key];
  if (!usage) return true;
  return !usage.p1 && !usage.p2;
}

function calculateWordScore(
  board: BoardCell[][],
  tiles: { row: number; col: number; letter: string }[],
  placedSet: Set<string>,
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  blankSet: Set<string> = new Set()
): number {
  let wordScore = 0;
  let wordMultiplier = 1;

  tiles.forEach(t => {
    const cell = board[t.row][t.col];
    const isNewlyPlaced = placedSet.has(`${t.row},${t.col}`);
    const isBlankTile = blankSet.has(`${t.row},${t.col}`);
    let letterScore = isBlankTile ? 0 : (TILE_POINTS[t.letter] || 0);

    if (isNewlyPlaced && canUseBonus(t.row, t.col, currentPlayer, bonusUsage, cell.bonus)) {
      const bonus = cell.bonus;
      if (bonus === "dl") letterScore *= 2;
      else if (bonus === "tl") letterScore *= 3;
      else if (bonus === "dw" || bonus === "star") wordMultiplier *= 2;
      else if (bonus === "tw") wordMultiplier *= 3;
    }

    wordScore += letterScore;
  });

  return wordScore * wordMultiplier;
}

export function updateBonusUsage(
  bonusUsage: BonusUsageMap,
  board: BoardCell[][],
  placedTiles: PlacedTile[],
  currentPlayer: number
): BonusUsageMap {
  const updated = { ...bonusUsage };
  const playerKey = currentPlayer === 1 ? "p1" : "p2";
  for (const tile of placedTiles) {
    const cell = board[tile.row][tile.col];
    if (cell.bonus !== "none") {
      const key = `${tile.row},${tile.col}`;
      const usage = updated[key];
      const alreadyUsed = usage && usage[playerKey];
      if (!alreadyUsed) {
        if (!updated[key]) {
          updated[key] = { p1: false, p2: false };
        }
        updated[key] = { ...updated[key], [playerKey]: true };
      }
    }
  }
  return updated;
}
