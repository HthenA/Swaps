import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GameMode, AIDifficulty } from "@shared/schema";
import { Users, Globe, Bot } from "lucide-react";

interface NewGameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateGame: (options: {
    player1Name: string;
    player2Name: string;
    gameMode: GameMode;
    aiDifficulty?: AIDifficulty;
  }) => void;
  isCreating: boolean;
}

export function NewGameDialog({ open, onOpenChange, onCreateGame, isCreating }: NewGameDialogProps) {
  const [p1, setP1] = useState("Player 1");
  const [p2, setP2] = useState("Player 2");
  const [mode, setMode] = useState<GameMode>("local");
  const [difficulty, setDifficulty] = useState<AIDifficulty>("medium");

  const modeOptions: { value: GameMode; label: string; desc: string; icon: typeof Users }[] = [
    { value: "local", label: "Pass & Play", desc: "Same device", icon: Users },
    { value: "online", label: "Online", desc: "Share a link", icon: Globe },
    { value: "ai", label: "vs Computer", desc: "Play the AI", icon: Bot },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="dialog-new-game">
        <DialogHeader>
          <DialogTitle className="text-xl">New Game</DialogTitle>
          <DialogDescription>Choose a game mode and set up your match.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label>Game Mode</Label>
            <div className="grid grid-cols-3 gap-2">
              {modeOptions.map(opt => (
                <button
                  key={opt.value}
                  data-testid={`mode-${opt.value}`}
                  onClick={() => setMode(opt.value)}
                  className={`
                    flex flex-col items-center gap-1 p-3 rounded-md text-center
                    transition-colors duration-150 cursor-pointer
                    ${mode === opt.value
                      ? "bg-primary/10 dark:bg-primary/20 ring-1 ring-primary/40 text-primary"
                      : "bg-muted text-muted-foreground hover-elevate"
                    }
                  `}
                >
                  <opt.icon className="w-5 h-5" />
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[10px] opacity-70">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="p1name">Your Name</Label>
            <Input
              id="p1name"
              data-testid="input-player1-name"
              value={p1}
              onChange={e => setP1(e.target.value)}
              placeholder="Player 1"
              maxLength={20}
            />
          </div>

          {mode === "local" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="p2name">Player 2</Label>
              <Input
                id="p2name"
                data-testid="input-player2-name"
                value={p2}
                onChange={e => setP2(e.target.value)}
                placeholder="Player 2"
                maxLength={20}
              />
            </div>
          )}

          {mode === "online" && (
            <div className="text-sm text-muted-foreground p-3 bg-muted rounded-md">
              A shareable link will be created. Send it to your friend to join the game.
            </div>
          )}

          {mode === "ai" && (
            <div className="flex flex-col gap-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as AIDifficulty)}>
                <SelectTrigger data-testid="select-difficulty">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy" data-testid="difficulty-easy">Easy - Rookie Bot</SelectItem>
                  <SelectItem value="medium" data-testid="difficulty-medium">Medium - WordBot</SelectItem>
                  <SelectItem value="hard" data-testid="difficulty-hard">Hard - HAL 9000</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            data-testid="button-start-game"
            onClick={() => onCreateGame({
              player1Name: p1 || "Player 1",
              player2Name: mode === "local" ? (p2 || "Player 2") : "Waiting...",
              gameMode: mode,
              aiDifficulty: mode === "ai" ? difficulty : undefined,
            })}
            disabled={isCreating}
            className="w-full"
          >
            {isCreating ? "Creating..." : mode === "online" ? "Create & Get Link" : "Start Game"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
