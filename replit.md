# replit.md

## Overview

This is a **Scrabble-like word game** built as a full-stack web application. Two players take turns placing letter tiles on a 15x15 board to form words, earning points based on letter values and bonus squares. The game includes dictionary validation, score tracking, tile bag management, and word history.

## User Preferences

Preferred communication style: Simple, everyday language.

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
- `GamePage` — main page, orchestrates game state and user interactions
- `GameBoard` — renders the 15x15 grid with bonus squares
- `TileRack` — displays the current player's tiles for selection
- `GameControls` — submit move, recall tiles, shuffle, pass, resign
- `ScorePanel` — shows both players' scores and tiles remaining
- `WordHistory` — scrollable list of played words

Game logic runs both client-side (for validation feedback in `client/src/lib/gameLogic.ts`) and server-side (authoritative validation in `server/gameEngine.ts`).

### Backend
- **Runtime**: Node.js with Express 5
- **Language**: TypeScript, executed via `tsx`
- **API Style**: RESTful JSON API under `/api/` prefix
- **Dev Server**: Vite middleware serves the frontend in development; static files in production
- **Dictionary**: A large `words.txt` file loaded into a `Set<string>` at startup for O(1) word validation

API Routes:
- `GET /api/games` — list all games
- `GET /api/games/:id` — get a specific game
- `POST /api/games` — create a new game (with player names)
- `POST /api/games/:id/move` — submit a move (place tiles)
- Additional routes for pass/resign likely exist in the full routes file

### Shared Code
- `shared/schema.ts` — single source of truth for:
  - Database schema (Drizzle ORM table definition for `games`)
  - TypeScript types (`Game`, `BoardCell`, `PlacedTile`, `WordResult`, `BonusType`)
  - Game constants (`BOARD_SIZE`, `TILE_POINTS`)
  - Utility functions (`createEmptyBoard`, `createTileBag`, `drawTiles`)
  - Zod validation schemas via `drizzle-zod`

### Data Storage
- **Database**: PostgreSQL via `DATABASE_URL` environment variable
- **ORM**: Drizzle ORM with `drizzle-kit` for schema management
- **Schema Push**: Use `npm run db:push` to sync schema to database (no migration files needed for development)
- **Connection**: `pg` Pool in `server/storage.ts`
- **Game State**: The entire game state (board, racks, tile bag, scores) is stored as JSONB columns in a single `games` table. Each game is identified by a UUID primary key.

### Build & Deployment
- **Dev**: `npm run dev` runs tsx to start the Express server with Vite middleware
- **Build**: `npm run build` runs a custom script that builds the Vite frontend and bundles the server with esbuild
- **Production**: `npm start` serves the built assets from `dist/`
- Server dependencies are bundled to reduce cold start times; only an allowlist of packages gets bundled (the rest are external)

## External Dependencies

### Database
- **PostgreSQL** — required, connection via `DATABASE_URL` environment variable
- **connect-pg-simple** — session storage (included in dependencies, may be used for future auth)

### Key NPM Packages
- **drizzle-orm** + **drizzle-kit** — database ORM and schema management
- **express** v5 — HTTP server
- **@tanstack/react-query** — async state management on the client
- **wouter** — client-side routing
- **zod** + **drizzle-zod** — schema validation
- **shadcn/ui** components (Radix UI + Tailwind CSS + class-variance-authority)
- **lucide-react** — icons

### Replit-Specific
- `@replit/vite-plugin-runtime-error-modal` — error overlay in development
- `@replit/vite-plugin-cartographer` and `@replit/vite-plugin-dev-banner` — dev tooling (only in non-production on Replit)

### No External APIs
The application is self-contained with no third-party API calls. Word validation uses a bundled dictionary file (`server/words.txt`).