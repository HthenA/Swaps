---
name: Overlay swap mechanic
description: How displaced tiles are handled when a player places a tile over an existing board letter.
---

When a player (human or AI) places a tile over an existing letter on the board, the displaced letter returns to that player's rack instead of disappearing.

**Rule:** `board[row][col].isBlank ? "?" : board[row][col].letter` — blank tiles always return as "?" (the wildcard), NOT as the letter they were representing.

**Why:** The blank tile has no inherent letter value; returning it as its displayed letter would incorrectly fix its identity. Players should get back a reusable blank.

**How to apply:** Both the human move handler and the AI move handler in `server/routes.ts` must collect `displacedLetters` from overlay positions and append them to `remainingRack` before the `drawTiles` refill step. The `Math.max(0, 7 - remainingRack.length)` guard prevents over-drawing if overlays push the rack above 7.

**UI hint:** A teal banner (data-testid="text-swap-hint") in `GamePage.tsx` shows "Swapping — you'll receive back: X" when any pending tile sits on an occupied cell.
