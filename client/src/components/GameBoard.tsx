import type { BoardCell, PlacedTile, BonusUsageMap } from "@shared/schema";
import { BOARD_SIZE } from "@shared/schema";
import { BoardCellComponent } from "./BoardCell";
import type { PendingTile } from "@/lib/gameLogic";

interface GameBoardProps {
  board: BoardCell[][];
  pendingTiles: PendingTile[];
  selectedCell: { row: number; col: number } | null;
  invalidCells: Set<string>;
  lastMove: PlacedTile[] | null;
  onCellClick: (row: number, col: number) => void;
  bonusUsage?: BonusUsageMap;
}

export function GameBoard({
  board,
  pendingTiles,
  selectedCell,
  invalidCells,
  lastMove,
  onCellClick,
  bonusUsage,
}: GameBoardProps) {
  const lastMoveSet = new Set((lastMove || []).map(t => `${t.row},${t.col}`));

  return (
    <div className="w-full max-w-[min(95vw,560px)] mx-auto" data-testid="game-board">
      <div
        className="grid gap-[1px] sm:gap-[2px] bg-stone-400/30 dark:bg-stone-700/30 p-[1px] sm:p-[2px] rounded-md"
        style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, 1fr)` }}
      >
        {board.map((row, r) =>
          row.map((cell, c) => {
            const pending = pendingTiles.find(t => t.row === r && t.col === c);
            const key = `${r},${c}`;
            const usage = bonusUsage?.[key];
            const isDepleted = usage ? usage.p1 && usage.p2 : false;
            return (
              <BoardCellComponent
                key={key}
                cell={cell}
                row={r}
                col={c}
                pending={pending}
                isSelected={selectedCell?.row === r && selectedCell?.col === c}
                isInvalid={invalidCells.has(key)}
                isLastMove={lastMoveSet.has(key)}
                isDepleted={isDepleted}
                onClick={() => onCellClick(r, c)}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
