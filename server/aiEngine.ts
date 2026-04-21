import type { BoardCell, PlacedTile, AIDifficulty, BonusUsageMap } from "@shared/schema";
import { BOARD_SIZE, TILE_POINTS } from "@shared/schema";
import { isValidWord, getDictionary } from "./dictionary";
import { validateAndScoreMove } from "./gameEngine";

interface AIMove {
  tiles: PlacedTile[];
  score: number;
  words: string[];
}

export function generateAIMove(
  board: BoardCell[][],
  rack: string[],
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  difficulty: AIDifficulty
): PlacedTile[] | null {
  const usableRack = rack.filter(l => l !== "?");
  const moves = findAllMoves(board, usableRack, currentPlayer, bonusUsage);

  if (moves.length === 0) return null;

  moves.sort((a, b) => b.score - a.score);

  if (difficulty === "hard") {
    return moves[0].tiles;
  } else if (difficulty === "medium") {
    const topN = Math.min(moves.length, Math.max(5, Math.floor(moves.length * 0.3)));
    const idx = Math.floor(Math.random() * topN);
    return moves[idx].tiles;
  } else {
    const bottomHalf = moves.slice(Math.floor(moves.length / 2));
    if (bottomHalf.length === 0) return moves[moves.length - 1].tiles;
    const shortMoves = bottomHalf.filter(m => m.tiles.length <= 3);
    const pool = shortMoves.length > 0 ? shortMoves : bottomHalf;
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx].tiles;
  }
}

function findAllMoves(
  board: BoardCell[][],
  rack: string[],
  currentPlayer: number,
  bonusUsage: BonusUsageMap
): AIMove[] {
  const moves: AIMove[] = [];
  const isFirstMove = !board.some(row => row.some(cell => cell.letter !== null));

  if (isFirstMove) {
    findFirstMoves(board, rack, currentPlayer, bonusUsage, moves);
  } else {
    findExtensionMoves(board, rack, currentPlayer, bonusUsage, moves);
  }

  return moves;
}

function findFirstMoves(
  board: BoardCell[][],
  rack: string[],
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  moves: AIMove[]
): void {
  const dict = getDictionary();
  const rackLetters = rack.join("");

  for (let len = 2; len <= Math.min(rack.length, 7); len++) {
    const combos = getCombinations(rack, len);

    for (const combo of combos) {
      const perms = getPermutations(combo);
      const seenWords = new Set<string>();

      for (const perm of perms) {
        const word = perm.join("");
        if (seenWords.has(word)) continue;
        seenWords.add(word);
        if (!dict.has(word)) continue;

        for (let startCol = Math.max(0, 7 - len + 1); startCol <= Math.min(7, BOARD_SIZE - len); startCol++) {
          if (startCol + len - 1 < 7 || startCol > 7) continue;

          const tiles: PlacedTile[] = perm.map((letter, i) => ({
            row: 7,
            col: startCol + i,
            letter,
            isOverlay: false,
          }));

          const result = validateAndScoreMove(board, tiles, rack, currentPlayer, bonusUsage);
          if (result.valid) {
            moves.push({
              tiles,
              score: result.totalScore,
              words: result.words.map(w => w.word),
            });
          }
        }
      }
    }

    if (moves.length > 200) break;
  }
}

function findExtensionMoves(
  board: BoardCell[][],
  rack: string[],
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  moves: AIMove[]
): void {
  const anchors: { row: number; col: number }[] = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].letter !== null) continue;
      const neighbors = [
        [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1],
      ];
      const hasNeighbor = neighbors.some(([nr, nc]) =>
        nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc].letter !== null
      );
      if (hasNeighbor) anchors.push({ row: r, col: c });
    }
  }

  const dict = getDictionary();

  for (const anchor of anchors) {
    tryPlaceAtAnchor(board, rack, anchor.row, anchor.col, "h", dict, currentPlayer, bonusUsage, moves);
    tryPlaceAtAnchor(board, rack, anchor.row, anchor.col, "v", dict, currentPlayer, bonusUsage, moves);

    if (moves.length > 500) break;
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].letter === null) continue;

      for (const letter of Array.from(new Set(rack))) {
        if (letter === board[r][c].letter) continue;
        const tiles: PlacedTile[] = [{
          row: r,
          col: c,
          letter,
          isOverlay: true,
        }];
        const result = validateAndScoreMove(board, tiles, rack, currentPlayer, bonusUsage);
        if (result.valid && result.totalScore > 0) {
          moves.push({
            tiles,
            score: result.totalScore,
            words: result.words.map(w => w.word),
          });
        }
      }

      if (moves.length > 500) break;
    }
    if (moves.length > 500) break;
  }
}

function tryPlaceAtAnchor(
  board: BoardCell[][],
  rack: string[],
  anchorRow: number,
  anchorCol: number,
  dir: "h" | "v",
  dict: Set<string>,
  currentPlayer: number,
  bonusUsage: BonusUsageMap,
  moves: AIMove[]
): void {
  for (let len = 1; len <= Math.min(rack.length, 4); len++) {
    const combos = getCombinations(rack, len);

    for (const combo of combos) {
      const perms = getPermutations(combo);
      const seenArrangements = new Set<string>();

      for (const perm of perms) {
        const key = perm.join("");
        if (seenArrangements.has(key)) continue;
        seenArrangements.add(key);

        if (dir === "h") {
          for (let offset = 0; offset < len; offset++) {
            const startCol = anchorCol - offset;
            if (startCol < 0 || startCol + len - 1 >= BOARD_SIZE) continue;

            let valid = true;
            const tiles: PlacedTile[] = [];
            const usedRack = [...rack];
            for (let i = 0; i < len; i++) {
              const col = startCol + i;
              if (board[anchorRow][col].letter !== null) {
                valid = false;
                break;
              }
              const rIdx = usedRack.indexOf(perm[i]);
              if (rIdx === -1) { valid = false; break; }
              usedRack.splice(rIdx, 1);
              tiles.push({ row: anchorRow, col, letter: perm[i], isOverlay: false });
            }
            if (!valid) continue;

            const result = validateAndScoreMove(board, tiles, rack, currentPlayer, bonusUsage);
            if (result.valid) {
              moves.push({
                tiles,
                score: result.totalScore,
                words: result.words.map(w => w.word),
              });
            }
          }
        } else {
          for (let offset = 0; offset < len; offset++) {
            const startRow = anchorRow - offset;
            if (startRow < 0 || startRow + len - 1 >= BOARD_SIZE) continue;

            let valid = true;
            const tiles: PlacedTile[] = [];
            const usedRack = [...rack];
            for (let i = 0; i < len; i++) {
              const row = startRow + i;
              if (board[row][anchorCol].letter !== null) {
                valid = false;
                break;
              }
              const rIdx = usedRack.indexOf(perm[i]);
              if (rIdx === -1) { valid = false; break; }
              usedRack.splice(rIdx, 1);
              tiles.push({ row, col: anchorCol, letter: perm[i], isOverlay: false });
            }
            if (!valid) continue;

            const result = validateAndScoreMove(board, tiles, rack, currentPlayer, bonusUsage);
            if (result.valid) {
              moves.push({
                tiles,
                score: result.totalScore,
                words: result.words.map(w => w.word),
              });
            }
          }
        }
      }
    }
  }
}

function getCombinations(arr: string[], len: number): string[][] {
  if (len === 0) return [[]];
  if (len > arr.length) return [];
  const result: string[][] = [];
  const seen = new Set<string>();

  function backtrack(start: number, current: string[]) {
    if (current.length === len) {
      const key = [...current].sort().join(",");
      if (!seen.has(key)) {
        seen.add(key);
        result.push([...current]);
      }
      return;
    }
    for (let i = start; i < arr.length; i++) {
      current.push(arr[i]);
      backtrack(i + 1, current);
      current.pop();
    }
  }

  backtrack(0, []);
  return result;
}

function getPermutations(arr: string[]): string[][] {
  if (arr.length <= 1) return [arr];
  const result: string[][] = [];
  const seen = new Set<string>();

  function permute(current: string[], remaining: string[]) {
    if (remaining.length === 0) {
      const key = current.join(",");
      if (!seen.has(key)) {
        seen.add(key);
        result.push([...current]);
      }
      return;
    }
    for (let i = 0; i < remaining.length; i++) {
      current.push(remaining[i]);
      const newRemaining = [...remaining.slice(0, i), ...remaining.slice(i + 1)];
      permute(current, newRemaining);
      current.pop();
    }
  }

  permute([], arr);
  return result;
}
