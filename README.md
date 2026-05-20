# Brand Radar

Automated monitoring system for branded Google SERP results. Classifies domains in search results into categories (official, affiliate, competitor, competitor_affiliate) using multi-signal scoring and tracks distribution over time.

## Quick Start

```bash
# Prerequisites: Bun >= 1.2, Node >= 20

# Install dependencies
bun install

# Install Playwright browsers
bunx playwright install chromium

# Run DB migrations
bun run db:migrate

# Start dev (API + Frontend in parallel)
bun run dev
```

- **API**: http://localhost:3000
- **Frontend**: http://localhost:5173

## Environment Variables

Create `.env` in the project root:

```env
RAPIDAPI_KEY=your_key_here   # RapidAPI key for google-scrape endpoint
DB_PATH=data/app.db          # SQLite database path
PORT=3000                    # API server port
LOG_LEVEL=info               # pino log level
SCAN_CRON=0 6 * * *         # Daily scan schedule (default: 06:00)
```

Get your RapidAPI key at: https://rapidapi.com/apigeek/api/google-scrape

## Usage

1. Open the frontend, add a **Company** (e.g. "StarCasino" with official URL `starcasino.nl`)
2. Add a **Location** (e.g. "Netherlands", lat/lng for NL)
3. Add a **Keyword** (e.g. "starcasino", linked to the location)
4. Link the keyword to the company
5. Trigger a scan via the Monitoring page or wait for the daily scheduler

Results appear on the Monitoring dashboard with category labels, confidence scores, and signal breakdowns.

## Project Structure

```
apps/api/          — Hono REST API + scheduler + classification pipeline (Bun)
apps/frontend/     — Svelte 5 SPA with Tailwind CSS
packages/db/       — Drizzle ORM schema + migrations (SQLite)
data/              — SQLite database file
```

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start API + frontend in parallel |
| `bun run dev:api` | Start API only |
| `bun run dev:frontend` | Start frontend only |
| `bun run build` | Production build |
| `bun run start` | Run production bundle |
| `bun run db:generate` | Generate new migration |
| `bun run db:migrate` | Apply migrations |
