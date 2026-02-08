import { Button } from "@/components/ui/button";
import { Check, RotateCcw, Shuffle, SkipForward, Flag, ArrowLeftRight } from "lucide-react";

interface GameControlsProps {
  onSubmit: () => void;
  onRecall: () => void;
  onShuffle: () => void;
  onPass: () => void;
  onResign: () => void;
  onSwapToggle: () => void;
  onSwapConfirm: () => void;
  hasPendingTiles: boolean;
  isSubmitting: boolean;
  isGameOver: boolean;
  disabled?: boolean;
  swapMode: boolean;
  hasSwapSelection: boolean;
  canSwap: boolean;
  previewScore?: number | null;
}

export function GameControls({
  onSubmit,
  onRecall,
  onShuffle,
  onPass,
  onResign,
  onSwapToggle,
  onSwapConfirm,
  hasPendingTiles,
  isSubmitting,
  isGameOver,
  disabled,
  swapMode,
  hasSwapSelection,
  canSwap,
  previewScore,
}: GameControlsProps) {
  if (isGameOver) return null;

  const isDisabled = disabled || isSubmitting;

  if (swapMode) {
    return (
      <div className="flex flex-col items-center gap-2" data-testid="game-controls">
        <div className="text-xs text-muted-foreground font-medium">
          Select tiles to swap, then confirm
        </div>
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Button
            data-testid="button-cancel-swap"
            variant="outline"
            size="sm"
            onClick={onSwapToggle}
          >
            <RotateCcw className="w-4 h-4 mr-1.5" />
            Cancel
          </Button>
          <Button
            data-testid="button-confirm-swap"
            size="sm"
            onClick={onSwapConfirm}
            disabled={!hasSwapSelection}
          >
            <ArrowLeftRight className="w-4 h-4 mr-1.5" />
            Swap Selected
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2" data-testid="game-controls">
      {previewScore !== null && previewScore !== undefined && hasPendingTiles && (
        <div className="text-sm font-bold tabular-nums text-primary" data-testid="text-preview-score">
          {previewScore > 0 ? `+${previewScore} points` : "No score"}
        </div>
      )}
      <div className="flex items-center justify-center gap-2 flex-wrap">
        <Button
          data-testid="button-recall"
          variant="outline"
          size="sm"
          onClick={onRecall}
          disabled={!hasPendingTiles || isDisabled}
        >
          <RotateCcw className="w-4 h-4 mr-1.5" />
          Recall
        </Button>

        <Button
          data-testid="button-shuffle"
          variant="outline"
          size="sm"
          onClick={onShuffle}
          disabled={isDisabled}
        >
          <Shuffle className="w-4 h-4 mr-1.5" />
          Shuffle
        </Button>

        <Button
          data-testid="button-swap"
          variant="outline"
          size="sm"
          onClick={onSwapToggle}
          disabled={isDisabled || !canSwap}
        >
          <ArrowLeftRight className="w-4 h-4 mr-1.5" />
          Swap
        </Button>

        <Button
          data-testid="button-pass"
          variant="outline"
          size="sm"
          onClick={onPass}
          disabled={isDisabled}
        >
          <SkipForward className="w-4 h-4 mr-1.5" />
          Pass
        </Button>

        <Button
          data-testid="button-submit"
          size="sm"
          onClick={onSubmit}
          disabled={!hasPendingTiles || isDisabled}
        >
          <Check className="w-4 h-4 mr-1.5" />
          {isSubmitting ? "Checking..." : "Play"}
        </Button>

        <Button
          data-testid="button-resign"
          variant="ghost"
          size="sm"
          onClick={onResign}
          disabled={isDisabled}
          className="text-muted-foreground"
        >
          <Flag className="w-4 h-4 mr-1.5" />
          Resign
        </Button>
      </div>
    </div>
  );
}
