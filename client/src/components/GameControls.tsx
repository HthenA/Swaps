import { Button } from "@/components/ui/button";
import { Check, RotateCcw, Shuffle, SkipForward, Flag } from "lucide-react";

interface GameControlsProps {
  onSubmit: () => void;
  onRecall: () => void;
  onShuffle: () => void;
  onPass: () => void;
  onResign: () => void;
  hasPendingTiles: boolean;
  isSubmitting: boolean;
  isGameOver: boolean;
}

export function GameControls({
  onSubmit,
  onRecall,
  onShuffle,
  onPass,
  onResign,
  hasPendingTiles,
  isSubmitting,
  isGameOver,
}: GameControlsProps) {
  if (isGameOver) return null;

  return (
    <div className="flex items-center justify-center gap-2 flex-wrap" data-testid="game-controls">
      <Button
        data-testid="button-recall"
        variant="outline"
        size="sm"
        onClick={onRecall}
        disabled={!hasPendingTiles || isSubmitting}
      >
        <RotateCcw className="w-4 h-4 mr-1.5" />
        Recall
      </Button>

      <Button
        data-testid="button-shuffle"
        variant="outline"
        size="sm"
        onClick={onShuffle}
        disabled={isSubmitting}
      >
        <Shuffle className="w-4 h-4 mr-1.5" />
        Shuffle
      </Button>

      <Button
        data-testid="button-pass"
        variant="outline"
        size="sm"
        onClick={onPass}
        disabled={isSubmitting}
      >
        <SkipForward className="w-4 h-4 mr-1.5" />
        Pass
      </Button>

      <Button
        data-testid="button-submit"
        size="sm"
        onClick={onSubmit}
        disabled={!hasPendingTiles || isSubmitting}
      >
        <Check className="w-4 h-4 mr-1.5" />
        {isSubmitting ? "Checking..." : "Play"}
      </Button>

      <Button
        data-testid="button-resign"
        variant="ghost"
        size="sm"
        onClick={onResign}
        disabled={isSubmitting}
        className="text-muted-foreground"
      >
        <Flag className="w-4 h-4 mr-1.5" />
        Resign
      </Button>
    </div>
  );
}
