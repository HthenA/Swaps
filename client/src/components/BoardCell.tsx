import { useState } from "react";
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
  isValidWord?: boolean;
  isPartOfFormedWord?: boolean;
  isAnimating?: boolean;
  animationDelay?: number;
  onClick: () => void;
  onDrop?: (row: number, col: number, dragData?: string) => void;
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
  isValidWord,
  isPartOfFormedWord,
  isAnimating,
  animationDelay = 0,
  onClick,
  onDrop,
}: BoardCellProps) {
  const [dragOver, setDragOver] = useState(false);
  const letter = pending?.letter || cell.letter;
  const bonus = BONUS_COLORS[cell.bonus];
  const isPending = !!pending;
  const hasLetter = !!letter;

  const tileBg = hasLetter
    ? (isDepleted ? TILE_BG_ON_BONUS["none"] : TILE_BG_ON_BONUS[cell.bonus])
    : "";
  const tileText = hasLetter
    ? (isDepleted ? TILE_TEXT_ON_BONUS["none"] : TILE_TEXT_ON_BONUS[cell.bonus])
    : "";

  let wordOutline = "";
  if (isPending && isPartOfFormedWord) {
    wordOutline = isValidWord
      ? "ring-2 ring-emerald-500 dark:ring-emerald-400 ring-offset-1"
      : "ring-2 ring-destructive ring-offset-1";
  }

  return (
    <button
      data-testid={`cell-${row}-${col}`}
      onClick={onClick}
      draggable={isPending}
      onDragStart={(e) => {
        if (!isPending) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/plain", `board:${row}:${col}`);
        e.dataTransfer.setData("application/x-board-tile", `${row}:${col}`);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const boardData = e.dataTransfer.getData("application/x-board-tile");
        if (boardData) {
          onDrop?.(row, col, `board:${boardData}`);
        } else {
          onDrop?.(row, col);
        }
      }}
      className={`
        relative flex items-center justify-center
        aspect-square w-full
        text-xs sm:text-sm font-bold
        transition-all duration-100
        rounded-sm
        ${hasLetter
          ? `${tileBg} ${tileText} ${isPending && !wordOutline ? "ring-2 ring-primary ring-offset-1" : ""}`
          : isDepleted
            ? "bg-muted text-muted-foreground/40"
            : `${bonus.bg} ${bonus.text}`
        }
        ${wordOutline}
        ${isSelected ? "ring-2 ring-primary ring-offset-1 scale-105" : ""}
        ${isInvalid ? "ring-2 ring-destructive ring-offset-1 animate-pulse" : ""}
        ${isLastMove && !isPending ? "ring-1 ring-primary/40" : ""}
        ${isAnimating ? "ring-2 ring-primary" : ""}
        ${!hasLetter ? "hover:brightness-110 active:brightness-95" : ""}
        ${dragOver ? "ring-2 ring-primary scale-105 brightness-110" : ""}
        ${isPending ? "cursor-grab active:cursor-grabbing" : ""}
      `}
      style={isAnimating ? {
        animation: `tile-fly-in 0.5s ease-out ${animationDelay}ms both`,
      } : undefined}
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
