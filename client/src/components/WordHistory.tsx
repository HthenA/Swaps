import { ScrollArea } from "@/components/ui/scroll-area";

interface WordEntry {
  player: number;
  playerName: string;
  words: string[];
  score: number;
  turnNumber: number;
}

interface WordHistoryProps {
  history: WordEntry[];
}

export function WordHistory({ history }: WordHistoryProps) {
  if (history.length === 0) {
    return (
      <div className="text-center text-sm text-muted-foreground py-4 italic">
        No words played yet
      </div>
    );
  }

  return (
    <ScrollArea className="h-40 sm:h-48" data-testid="word-history">
      <div className="flex flex-col gap-1 px-1">
        {history.map((entry, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-2 text-sm py-1 px-2 rounded-sm"
            data-testid={`history-entry-${i}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`
                w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0
                ${entry.player === 1
                  ? "bg-primary/20 text-primary"
                  : "bg-accent text-accent-foreground"
                }
              `}>
                {entry.player}
              </span>
              <span className="font-medium truncate text-foreground">
                {entry.words.join(", ")}
              </span>
            </div>
            <span className="font-bold tabular-nums text-foreground shrink-0">
              +{entry.score}
            </span>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
