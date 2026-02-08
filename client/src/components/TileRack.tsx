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
}

export function TileRack({ tiles, selectedIndex, onSelect, disabled, usedIndices, swapMode, swapSelected, onDragStart }: TileRackProps) {
  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2" data-testid="tile-rack">
      {tiles.map((letter, i) => {
        const isUsed = usedIndices.has(i);
        const isSelected = selectedIndex === i;
        const isSwapSelected = swapMode && swapSelected?.has(i);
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
              e.dataTransfer.effectAllowed = "move";
              onDragStart?.(i);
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
              ${!disabled && !isUsed && !swapMode ? "cursor-grab active:cursor-grabbing" : ""}
            `}
          >
            <span>{letter}</span>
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
