import type { BoardCell as BoardCellType } from "@shared/schema";
import { TILE_POINTS } from "@shared/schema";
import { BONUS_COLORS, TILE_BG_ON_BONUS, TILE_TEXT_ON_BONUS } from "@/lib/gameConstants";
import type { PendingTile } from "@/lib/gameLogic";
import { Star } from "lucide-react";

interface BoardCellProps {
  cell: BoardCellType;
  row: number;
  col: number;
  pending?: PendingTile;
  isSelected: boolean;
  isInvalid: boolean;
  isLastMove: boolean;
  isDepleted?: boolean;
  onClick: () => void;
}

export function BoardCellComponent({
  cell,
  row,
  col,
  pending,
  isSelected,
  isInvalid,
  isLastMove,
  isDepleted,
  onClick,
}: BoardCellProps) {
  const letter = pending?.letter || cell.letter;
  const bonus = BONUS_COLORS[cell.bonus];
  const isPending = !!pending;
  const hasLetter = !!letter;

  const tileBg = hasLetter ? TILE_BG_ON_BONUS[cell.bonus] : "";
  const tileText = hasLetter ? TILE_TEXT_ON_BONUS[cell.bonus] : "";

  return (
    <button
      data-testid={`cell-${row}-${col}`}
      onClick={onClick}
      className={`
        relative flex items-center justify-center
        aspect-square w-full
        text-xs sm:text-sm font-bold
        transition-all duration-100
        rounded-sm
        ${hasLetter
          ? `${tileBg} ${tileText} ${isPending ? "ring-2 ring-primary ring-offset-1" : ""}`
          : isDepleted
            ? "bg-muted text-muted-foreground/40"
            : `${bonus.bg} ${bonus.text}`
        }
        ${isSelected ? "ring-2 ring-primary ring-offset-1 scale-105" : ""}
        ${isInvalid ? "ring-2 ring-destructive ring-offset-1 animate-pulse" : ""}
        ${isLastMove && !isPending ? "ring-1 ring-primary/40" : ""}
        ${!hasLetter ? "hover:brightness-110 active:brightness-95" : ""}
      `}
    >
      {hasLetter ? (
        <>
          <span className="text-[10px] sm:text-sm font-black leading-none select-none">
            {letter}
          </span>
          <span className="absolute bottom-[1px] right-[2px] text-[6px] sm:text-[8px] font-semibold opacity-70 select-none">
            {TILE_POINTS[letter] || 0}
          </span>
        </>
      ) : cell.bonus === "star" ? (
        <Star className={`w-3 h-3 sm:w-4 sm:h-4 fill-current ${isDepleted ? "opacity-30" : ""}`} />
      ) : (
        <span className={`text-[6px] sm:text-[8px] font-bold uppercase select-none ${isDepleted ? "opacity-30 line-through" : "opacity-60"}`}>
          {bonus.label}
        </span>
      )}
    </button>
  );
}
