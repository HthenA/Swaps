# replit.md

## Overview

**ReWord** is a Scrabble-like word game with a unique "play-over" mechanic where players can place letters over existing tiles to change words. Built as a full-stack web application with user authentication (Replit Auth) and three game modes: random matchmaking ("Match Me"), friend invites via shareable links, and single-player vs AI with easy/medium/hard difficulty levels. Features a 15x15 board with bonus squares, tile racks, scoring with multipliers, dictionary validation, word history, game history tracking with winners, and active game management.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes

- **Replit Auth Integration**: Email/Google login with username support, session management
- **Game Modes**: Match Me (random matchmaking), Invite Friend (shareable links), Play Computer (AI with difficulty)
- **User Dashboard**: HomePage with active games (Your Turn / Their Turn), past games with winner highlights, play again
- **Winner Tracking**: Games track winnerUserId and winnerName; displayed in game history
- **Consecutive Pass Ending**: Game ends when both players pass consecutively
- **Landing Page**: Hero image, feature cards, and login CTA for unauthenticated users
- **JoinPage Auto-Join**: Authenticated users auto-join games; unauthenticated get login prompt
- **Official Scrabble Dictionary**: TWL06 (178k tournament-legal words)
- **Drag and Drop**: Tiles can be dragged from rack to board cells (in addition to click-to-place)
- **Preview Score**: Shows "+X points" above controls when pending tiles form valid words
- **Word Validity Outlines**: Green ring on pending tiles forming valid words, red ring for invalid words
- **Tile Swap Feature**: Players can select tiles to swap from bag as a turn
- **AI Overlay Moves**: AI considers overlaying existing letters to change words
- **AI Move Animation**: Board cells bounce briefly when AI places tiles
- **Turn Banner**: Shows "Player played WORD for X pts" between turns
- **Last-Turn Warning**: Yellow banner when tile bag is empty
- **Same-Letter Overlay Prevention**: Can't place a letter over the same letter
- **AI Rack Hidden**: Computer's tiles are hidden during AI games; tile rack always shows the human player's tiles
- **Bonus Square First-Use-Only**: Bonus squares (DL, TL, DW, TW, star) can only be used once total; after first use, tiles on them display regular amber colors
- **Blank Tiles**: 2 blank tiles (`?` in rack, shown as ★) — when placed, player is prompted for the letter it represents; scores 0 points but counts toward word formation
- **End-Game Final Turns**: When the tile bag empties, a `finalTurnsLeft` countdown starts at 2. Each subsequent move or pass decrements it; when it reaches 0 the game ends. This gives each player exactly one more turn after the bag runs out. Two consecutive passes still end the game immediately regardless.
- **End-Game Rack Penalty**: When the game ends, each player's remaining rack tile values are deducted from their final score
- **New Letter Distribution**: 92-tile bag with E×10, A×7, I×7, O×6, N/R/T×6, D/L/S/U×4, G×3, B/C/F/H/M/P/V/W/Y×2, J/K/Q/X/Z×1, blanks×2
- **Letter Avatars**: Every player gets a colored circular avatar with the first letter of their username; color is hashed from name. Used in header, score panel, invitations, and game-invitation modal.
- **Match Me Invitation Flow**: When a user clicks "Match Me", a fresh game opens for them alone. After they play the first word, the system picks a random other registered user and sends them an in-game invitation ("X wants to play with you. Accept game?"). The invitee sees a "Game Invitations" card on their dashboard with Accept/Decline buttons, or a modal if they navigate to the game URL. If declined, the game is deleted entirely and counts in neither player's win/loss record. While waiting for acceptance the inviter sees a "Waiting for X to accept..." banner.
- **AI End-Game Play Again**: When a single-player AI game ends, the game-over card shows a "Play Again" button that immediately starts a fresh AI game with the same difficulty without going back to the home page.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight client-side router)
- **State Management**: TanStack React Query for server state; React useState for local UI state (selected tiles, pending placements)
- **UI Components**: shadcn/ui (new-york style) built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming (light/dark mode support)
- **Build Tool**: Vite with HMR in development
- **Path Aliases**: `@/` maps to `client/src/`, `@shared/` maps to `shared/`

Key frontend components:
- `GamePage` — main page, orchestrates game state and user interactions; handles all three game modes
- `GameBoard` — renders the 15x15 grid with bonus squares, shows depleted bonuses
- `BoardCell` — individual cell with overlay support, bonus depletion display
- `TileRack` — displays the current player's tiles for selection
- `GameControls` — submit move, recall tiles, shuffle, pass, resign
- `ScorePanel` — shows both players' scores, tiles remaining, game mode badge
- `WordHistory` — scrollable list of played words with player indicators
- `NewGameDialog` — mode selection (local/online/AI), player names, AI difficulty
- `JoinPage` — page for joining online games via shareable link

Game logic runs both client-side (for validation feedback in `client/src/lib/gameLogic.ts`) and server-side (authoritative validation in `server/gameEngine.ts`).

### Backend
- **Runtime**: Node.js with Express 5
- **Language**: TypeScript, executed via `tsx`
- **API Style**: RESTful JSON API under `/api/` prefix
- **WebSocket**: Real-time multiplayer updates via `ws` library on `/ws` path
- **Dev Server**: Vite middleware serves the frontend in development; static files in production
- **Dictionary**: A large `words.txt` file loaded into a `Set<string>` at startup for O(1) word validation
- **AI Engine**: `server/aiEngine.ts` — word-finding algorithm that searches dictionary for valid moves with difficulty-based selection

API Routes:
- `GET /api/games` — list all games
- `GET /api/games/:id` — get a specific game (masks opponent rack for online/match games)
- `POST /api/games` — create a new game (with gameMode, aiDifficulty); requires auth
- `POST /api/games/match` — find or create random match; requires auth
- `GET /api/user/games/active` — get user's active games; requires auth
- `GET /api/user/games/history` — get user's finished games; requires auth
- `POST /api/user/username` — set/update username; requires auth
- `POST /api/games/:id/move` — submit a move (place tiles); validates token or userId
- `POST /api/games/:id/pass` — pass turn; validates token or userId; tracks consecutive passes
- `POST /api/games/:id/resign` — resign; validates token or userId
- `POST /api/games/:id/swap` — swap tiles from rack with bag as a turn
- `POST /api/games/:id/join` — join an online game (returns seat token)
- `GET /api/dictionary/check/:word` — check if a word is valid (returns {word, valid})

### WebSocket Server (`server/websocket.ts`)
- Listens on `/ws` path
- Clients send `{ type: "join", gameId }` to subscribe to game updates
- Server broadcasts `{ type: "gameUpdated", gameId }` when moves are made
- Used by online multiplayer mode for real-time turn notifications

### AI Engine (`server/aiEngine.ts`)
- Searches dictionary for valid words that can be formed from available rack tiles + board letters
- Finds horizontal and vertical placements across entire board
- Difficulty levels:
  - **Easy**: Plays short words (2-4 letters), picks randomly from bottom 30% of valid moves
  - **Medium**: Picks randomly from top 50% of valid moves
  - **Hard**: Always plays the highest-scoring move
- Automatically plays after human turn with 1-2.5s realistic delay
- Falls back to passing if no valid moves found

### Shared Code
- `shared/schema.ts` — single source of truth for:
  - Database schema (Drizzle ORM table definition for `games`)
  - TypeScript types (`Game`, `BoardCell`, `PlacedTile`, `WordResult`, `BonusType`, `WordHistoryEntry`)
  - Game constants (`BOARD_SIZE`, `TILE_POINTS`)
  - Utility functions (`createEmptyBoard`, `createTileBag`, `drawTiles`)
  - Zod validation schemas via `drizzle-zod`

### Data Storage
- **Database**: PostgreSQL via `DATABASE_URL` environment variable
- **ORM**: Drizzle ORM with `drizzle-kit` for schema management
- **Schema Push**: Use `npm run db:push` to sync schema to database (no migration files needed for development)
- **Connection**: `pg` Pool in `server/storage.ts`
- **Game State**: The entire game state (board, racks, tile bag, scores, bonus usage, word history) is stored as JSONB columns in a single `games` table. Each game is identified by a UUID primary key.

### Build & Deployment
- **Dev**: `npm run dev` runs tsx to start the Express server with Vite middleware
- **Build**: `npm run build` runs a custom script that builds the Vite frontend and bundles the server with esbuild
- **Production**: `npm start` serves the built assets from `dist/`
- Server dependencies are bundled to reduce cold start times; only an allowlist of packages gets bundled (the rest are external)

## Game Mechanics

### Play-Over Mechanic
Players can place tiles on top of existing tiles to change words. The overlay changes the letter but keeps the position occupied.

### Bonus Square Rules
- Standard Scrabble bonus layout: DL, TL, DW, TW, and center star
- **Usage Limit**: Each bonus square can only be used **once per player** for scoring purposes
- Tracked via `bonusUsage` map: `{ "row,col": { p1: boolean, p2: boolean } }`
- Depleted bonuses (used by both players) show dimmed with strikethrough in the UI

### Online Multiplayer Security
- Each player gets a random UUID seat token on game creation/join
- Tokens stored in localStorage on the client
- Move/pass/resign endpoints validate token matches current player
- GET game endpoint masks opponent's rack (shows "?" tiles)
- Share links use `/join/:gameId` format — the link itself is the invitation

## External Dependencies

### Database
- **PostgreSQL** — required, connection via `DATABASE_URL` environment variable
- **connect-pg-simple** — session storage (included in dependencies)

### Key NPM Packages
- **drizzle-orm** + **drizzle-kit** — database ORM and schema management
- **express** v5 — HTTP server
- **ws** — WebSocket server for real-time multiplayer
- **@tanstack/react-query** — async state management on the client
- **wouter** — client-side routing
- **zod** + **drizzle-zod** — schema validation
- **shadcn/ui** components (Radix UI + Tailwind CSS + class-variance-authority)
- **lucide-react** — icons
- **uuid** — generating seat tokens for multiplayer

### Replit-Specific
- `@replit/vite-plugin-runtime-error-modal` — error overlay in development
- `@replit/vite-plugin-cartographer` and `@replit/vite-plugin-dev-banner` — dev tooling (only in non-production on Replit)

### No External APIs
The application is self-contained with no third-party API calls. Word validation uses a bundled dictionary file (`server/words.txt`).
