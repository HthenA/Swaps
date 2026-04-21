import type { BoardCell, PlacedTile, BonusUsageMap } from "@shared/schema";
import { TILE_POINTS, BOARD_SIZE } from "@shared/schema";

export interface PendingTile {
  letter: string;
  row: number;
  col: number;
  rackIndex: number;
  isBlank?: boolean;
}

export function validatePlacement(
  board: BoardCell[][],
  pending: PendingTile[]
): { valid: boolean; error?: string } {
  if (pending.length === 0) {
    return { valid: false, error: "Place at least one tile" };
  }

  for (const t of pending) {
    const existingLetter = board[t.row][t.col].letter;
    if (existingLetter !== null && existingLetter === t.letter) {
      return { valid: false, error: `Cannot place "${t.letter}" over the same letter` };
    }
  }

  const isFirstMove = !board.some(row => row.some(cell => cell.letter !== null));
  if (isFirstMove) {
    const hitCenter = pending.some(t => t.row === 7 && t.col === 7);
    if (!hitCenter) {
      return { valid: false, error: "First word must cross the center star" };
    }
  }

  const rows = new Set(pending.map(t => t.row));
  const cols = new Set(pending.map(t => t.col));
  const isHorizontal = rows.size === 1;
  const isVertical = cols.size === 1;

  if (!isHorizontal && !isVertical) {
    return { valid: false, error: "Tiles must be in a single row or column" };
  }

  if (isHorizontal) {
    const row = pending[0].row;
    const sortedCols = Array.from(cols).sort((a, b) => a - b);
    for (let c = sortedCols[0]; c <= sortedCols[sortedCols.length - 1]; c++) {
      const hasPending = pending.some(t => t.col === c);
      const hasExisting = board[row][c].letter !== null;
      if (!hasPending && !hasExisting) {
        return { valid: false, error: "Tiles must be contiguous (no gaps)" };
      }
    }
  } else {
    const col = pending[0].col;
    const sortedRows = Array.from(rows).sort((a, b) => a - b);
    for (let r = sortedRows[0]; r <= sortedRows[sortedRows.length - 1]; r++) {
      const hasPending = pending.some(t => t.row === r);
      const hasExisting = board[r][col].letter !== null;
      if (!hasPending && !hasExisting) {
        return { valid: false, error: "Tiles must be contiguous (no gaps)" };
      }
    }
  }

  if (!isFirstMove) {
    const touchesExisting = pending.some(t => {
      if (board[t.row][t.col].letter !== null) return true;
      const neighbors = [
        [t.row - 1, t.col], [t.row + 1, t.col],
        [t.row, t.col - 1], [t.row, t.col + 1],
      ];
      return neighbors.some(([r, c]) => {
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
        if (pending.some(p => p.row === r && p.col === c)) return false;
        return board[r][c].letter !== null;
      });
    });
    if (!touchesExisting) {
      return { valid: false, error: "New tiles must connect to existing words" };
    }
  }

  return { valid: true };
}

export function getFormedWords(
  board: BoardCell[][],
  pending: PendingTile[]
): { word: string; tiles: { row: number; col: number; letter: string; isNew: boolean }[] }[] {
  const tempBoard = board.map(row => row.map(cell => ({ ...cell })));
  pending.forEach(t => {
    tempBoard[t.row][t.col] = { ...tempBoard[t.row][t.col], letter: t.letter, isNew: true };
  });

  const pendingSet = new Set(pending.map(t => `${t.row},${t.col}`));
  const words: { word: string; tiles: { row: number; col: number; letter: string; isNew: boolean }[] }[] = [];

  function getWordAt(row: number, col: number, dir: "h" | "v") {
    let sr = row, sc = col;
    if (dir === "h") {
      while (sc > 0 && tempBoard[sr][sc - 1].letter) sc--;
      const tiles: { row: number; col: number; letter: string; isNew: boolean }[] = [];
      let c = sc;
      while (c < BOARD_SIZE && tempBoard[sr][c].letter) {
        tiles.push({ row: sr, col: c, letter: tempBoard[sr][c].letter!, isNew: pendingSet.has(`${sr},${c}`) });
        c++;
      }
      if (tiles.length > 1) return { word: tiles.map(t => t.letter).join(""), tiles };
    } else {
      while (sr > 0 && tempBoard[sr - 1][sc].letter) sr--;
      const tiles: { row: number; col: number; letter: string; isNew: boolean }[] = [];
      let r = sr;
      while (r < BOARD_SIZE && tempBoard[r][sc].letter) {
        tiles.push({ row: r, col: sc, letter: tempBoard[r][sc].letter!, isNew: pendingSet.has(`${r},${sc}`) });
        r++;
      }
      if (tiles.length > 1) return { word: tiles.map(t => t.letter).join(""), tiles };
    }
    return null;
  }

  const rows = new Set(pending.map(t => t.row));
  const cols = new Set(pending.map(t => t.col));
  const isHorizontal = rows.size === 1;

  if (isHorizontal && pending.length > 0) {
    const mainWord = getWordAt(pending[0].row, pending[0].col, "h");
    if (mainWord) words.push(mainWord);
    pending.forEach(t => {
      const cross = getWordAt(t.row, t.col, "v");
      if (cross) words.push(cross);
    });
  } else if (pending.length > 0) {
    const mainWord = getWordAt(pending[0].row, pending[0].col, "v");
    if (mainWord) words.push(mainWord);
    pending.forEach(t => {
      const cross = getWordAt(t.row, t.col, "h");
      if (cross) words.push(cross);
    });
  }

  if (pending.length === 1) {
    const h = getWordAt(pending[0].row, pending[0].col, "h");
    const v = getWordAt(pending[0].row, pending[0].col, "v");
    const wordSet = new Set(words.map(w => w.tiles.map(t => `${t.row},${t.col}`).join("|")));
    if (h && !wordSet.has(h.tiles.map(t => `${t.row},${t.col}`).join("|"))) words.push(h);
    if (v && !wordSet.has(v.tiles.map(t => `${t.row},${t.col}`).join("|"))) words.push(v);
  }

  return words;
}

export function calculateScore(
  board: BoardCell[][],
  wordTiles: { row: number; col: number; letter: string; isNew: boolean }[],
  currentPlayer?: number,
  bonusUsage?: BonusUsageMap,
  blankSet?: Set<string>
): number {
  let wordScore = 0;
  let wordMultiplier = 1;

  wordTiles.forEach(t => {
    const cell = board[t.row][t.col];
    const isBlankTile = blankSet?.has(`${t.row},${t.col}`) || (!t.isNew && cell.isBlank);
    let letterScore = isBlankTile ? 0 : (TILE_POINTS[t.letter] || 0);

    if (t.isNew) {
      let canUse = true;
      if (bonusUsage && cell.bonus !== "none") {
        const key = `${t.row},${t.col}`;
        const usage = bonusUsage[key];
        if (usage && (usage.p1 || usage.p2)) canUse = false;
      }
      if (canUse) {
        if (cell.bonus === "dl") letterScore *= 2;
        else if (cell.bonus === "tl") letterScore *= 3;
        else if (cell.bonus === "dw" || cell.bonus === "star") wordMultiplier *= 2;
        else if (cell.bonus === "tw") wordMultiplier *= 3;
      }
    }

    wordScore += letterScore;
  });

  return wordScore * wordMultiplier;
}
