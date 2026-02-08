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

interface NewGameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateGame: (player1: string, player2: string) => void;
  isCreating: boolean;
}

export function NewGameDialog({ open, onOpenChange, onCreateGame, isCreating }: NewGameDialogProps) {
  const [p1, setP1] = useState("Player 1");
  const [p2, setP2] = useState("Player 2");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="dialog-new-game">
        <DialogHeader>
          <DialogTitle className="text-xl">New Game</DialogTitle>
          <DialogDescription>Enter names for both players to start a new game.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="p1name">Player 1</Label>
            <Input
              id="p1name"
              data-testid="input-player1-name"
              value={p1}
              onChange={e => setP1(e.target.value)}
              placeholder="Player 1"
              maxLength={20}
            />
          </div>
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
        </div>
        <DialogFooter>
          <Button
            data-testid="button-start-game"
            onClick={() => onCreateGame(p1 || "Player 1", p2 || "Player 2")}
            disabled={isCreating}
            className="w-full"
          >
            {isCreating ? "Creating..." : "Start Game"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
