import { Trophy, User } from "lucide-react";

interface ScorePanelProps {
  player1Name: string;
  player2Name: string;
  player1Score: number;
  player2Score: number;
  currentPlayer: number;
  tilesRemaining: number;
  isGameOver: boolean;
}

export function ScorePanel({
  player1Name,
  player2Name,
  player1Score,
  player2Score,
  currentPlayer,
  tilesRemaining,
  isGameOver,
}: ScorePanelProps) {
  return (
    <div className="flex items-center justify-between gap-2 w-full max-w-[min(95vw,560px)] mx-auto" data-testid="score-panel">
      <PlayerScore
        name={player1Name}
        score={player1Score}
        isActive={!isGameOver && currentPlayer === 1}
        isWinner={isGameOver && player1Score > player2Score}
        playerNum={1}
      />

      <div className="flex flex-col items-center gap-0.5 shrink-0">
        <div className="text-[10px] sm:text-xs text-muted-foreground font-medium uppercase tracking-wider">
          Bag
        </div>
        <div className="text-sm sm:text-base font-bold text-foreground" data-testid="text-tiles-remaining">
          {tilesRemaining}
        </div>
      </div>

      <PlayerScore
        name={player2Name}
        score={player2Score}
        isActive={!isGameOver && currentPlayer === 2}
        isWinner={isGameOver && player2Score > player1Score}
        playerNum={2}
      />
    </div>
  );
}

function PlayerScore({
  name,
  score,
  isActive,
  isWinner,
  playerNum,
}: {
  name: string;
  score: number;
  isActive: boolean;
  isWinner: boolean;
  playerNum: number;
}) {
  return (
    <div
      data-testid={`score-player-${playerNum}`}
      className={`
        flex items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 rounded-md
        transition-all duration-200
        ${isActive
          ? "bg-primary/10 dark:bg-primary/20 ring-1 ring-primary/30"
          : "bg-card"
        }
        ${isWinner ? "ring-2 ring-amber-400" : ""}
      `}
    >
      <div className={`
        flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full
        ${isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}
        ${isWinner ? "bg-amber-400 text-amber-900" : ""}
      `}>
        {isWinner ? <Trophy className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
      </div>
      <div className="flex flex-col min-w-0">
        <span className={`text-xs sm:text-sm font-semibold truncate ${isActive ? "text-primary" : "text-foreground"}`}>
          {name}
        </span>
        <span className="text-base sm:text-lg font-black tabular-nums text-foreground">
          {score}
        </span>
      </div>
    </div>
  );
}
