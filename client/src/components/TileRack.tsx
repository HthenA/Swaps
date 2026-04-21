import { useState, useRef } from "react";
import { TILE_POINTS } from "@shared/schema";

interface TileRackProps {
  tiles: string[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  disabled: boolean;
  usedIndices: Set<number>;
  swapMode?: boolean;
  swapSelected?: Set<number>;
  onDragStart?: (index: number) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void;
  onRecallFromBoard?: (row: number, col: number) => void;
}

export function TileRack({ tiles, selectedIndex, onSelect, disabled, usedIndices, swapMode, swapSelected, onDragStart, onReorder, onRecallFromBoard }: TileRackProps) {
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [boardDragOver, setBoardDragOver] = useState(false);
  const dragFromRef = useRef<number | null>(null);

  return (
    <div
      className={`flex items-center justify-center gap-1.5 sm:gap-2 p-1 rounded-lg transition-colors ${boardDragOver ? "ring-2 ring-primary bg-primary/10" : ""}`}
      data-testid="tile-rack"
      onDragOver={(e) => {
        const hasBoardData = e.dataTransfer.types.includes("application/x-board-tile");
        if (!hasBoardData) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setBoardDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setBoardDragOver(false);
      }}
      onDrop={(e) => {
        const boardData = e.dataTransfer.getData("application/x-board-tile");
        if (boardData) {
          e.preventDefault();
          const parts = boardData.split(":").map(Number);
          const fromRow = parts[0];
          const fromCol = parts[1];
          if (!isNaN(fromRow) && !isNaN(fromCol)) {
            onRecallFromBoard?.(fromRow, fromCol);
          }
        }
        setBoardDragOver(false);
      }}
    >
      {tiles.map((letter, i) => {
        const isUsed = usedIndices.has(i);
        const isSelected = selectedIndex === i;
        const isSwapSelected = swapMode && swapSelected?.has(i);
        const isDragTarget = dragOverIndex === i && dragFromRef.current !== null && dragFromRef.current !== i;
        return (
          <button
            key={`${i}-${letter}`}
            data-testid={`rack-tile-${i}`}
            disabled={disabled || isUsed}
            draggable={!disabled && !isUsed && !swapMode}
            onClick={() => onSelect(i)}
            onDragStart={(e) => {
              if (disabled || isUsed || swapMode) return;
              e.dataTransfer.setData("text/plain", String(i));
              e.dataTransfer.setData("application/x-rack-tile", String(i));
              e.dataTransfer.effectAllowed = "move";
              dragFromRef.current = i;
              onDragStart?.(i);
            }}
            onDragOver={(e) => {
              const hasBoardData = e.dataTransfer.types.includes("application/x-board-tile");
              if (hasBoardData) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setBoardDragOver(true);
                return;
              }
              if (isUsed) return;
              const hasRackData = e.dataTransfer.types.includes("application/x-rack-tile");
              if (!hasRackData) return;
              if (dragFromRef.current === i) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setDragOverIndex(i);
            }}
            onDragLeave={() => {
              if (dragOverIndex === i) setDragOverIndex(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const boardData = e.dataTransfer.getData("application/x-board-tile");
              if (boardData) {
                const parts = boardData.split(":").map(Number);
                if (!isNaN(parts[0]) && !isNaN(parts[1])) {
                  onRecallFromBoard?.(parts[0], parts[1]);
                }
                setBoardDragOver(false);
                return;
              }
              const fromIdx = parseInt(e.dataTransfer.getData("application/x-rack-tile"), 10);
              if (!isNaN(fromIdx) && fromIdx !== i && !isUsed) {
                onReorder?.(fromIdx, i);
              }
              dragFromRef.current = null;
              setDragOverIndex(null);
            }}
            onDragEnd={() => {
              dragFromRef.current = null;
              setDragOverIndex(null);
            }}
            className={`
              relative flex items-center justify-center
              w-10 h-10 sm:w-12 sm:h-12
              rounded-md font-black text-base sm:text-lg
              transition-all duration-150
              select-none
              ${isUsed
                ? "opacity-20 cursor-not-allowed bg-muted text-muted-foreground"
                : isSwapSelected
                  ? "bg-destructive/20 text-destructive ring-2 ring-destructive ring-offset-1 ring-offset-background"
                  : isSelected
                    ? "bg-primary text-primary-foreground scale-110 shadow-lg ring-2 ring-primary ring-offset-2 ring-offset-background"
                    : "bg-amber-100 dark:bg-amber-900/60 text-stone-900 dark:text-amber-100 hover:brightness-110 active:scale-95 cursor-pointer shadow-sm"
              }
              ${isDragTarget ? "ring-2 ring-primary scale-105" : ""}
              ${!disabled && !isUsed && !swapMode ? "cursor-grab active:cursor-grabbing" : ""}
            `}
          >
            <span className={letter === "?" ? "italic opacity-60" : ""}>{letter === "?" ? "★" : letter}</span>
            <span className="absolute bottom-[2px] right-[3px] text-[7px] sm:text-[8px] font-semibold opacity-60">
              {TILE_POINTS[letter] || 0}
            </span>
          </button>
        );
      })}
      {tiles.length === 0 && (
        <div className="text-sm text-muted-foreground italic py-2">No tiles remaining</div>
      )}
    </div>
  );
}
