# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL (Replit built-in, `DATABASE_URL`) + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── chicken-tracker/    # Stephens Poultry Farm Planner (React + Vite)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Application: Stephens Poultry Farm Planner

A full-stack poultry farm management app pre-loaded with data from the original Excel spreadsheet.

### Features (All pages auto-adapt to flock type)

**Layer Flock Mode:**
- **Dashboard** – Live flock overview, financial summary, pricing strategy, egg production chart
- **Daily Records** – Log daily feed, eggs collected/sold, bird deaths, revenue
- **Egg Production** – Weekly projected vs actual egg tracking
- **Reports** – Daily records, expenses, egg production & financial tabs with Excel export

**Broiler Flock Mode:**
- **Dashboard (Broiler)** – KPI cards: birds alive, avg live weight, FCR, estimated revenue, feed cost; weight gain chart, feed chart, harvest progress bar
- **Broiler Records** – Daily: birds alive, deaths, feed consumed, avg live weight; FCR/mortality analytics, revenue projections
- **Reports (Broiler)** – Overview (KPIs + charts), Records table, Financial (harvest revenue, cost breakdown, profitability); Excel export

**Shared Modules:**
- **Expenses** – Categorized expense log with totals (both flock types)
- **Feed Formula** – Ingredient prices and formulation per feed phase; Koudijs KLC preset dropdown
- **Flock Settings** – Farm name, birds, start date, pricing, cycle settings
- **Manage Flocks** – 2-step creation: choose type (large Layer/Broiler cards) → fill details; nav adapts per flock type

### Flock Types
- **Layer**: Long cycle (~80 weeks), egg production focus; shows Egg Production in nav; layer dashboard + layer reports
- **Broiler**: Short cycle (6–8 weeks), meat production focus; shows Broiler Records in nav; broiler dashboard + broiler reports; tracks FCR, avg weight, mortality, projected harvest revenue
- Flock switcher (sidebar dropdown) shows Egg/Flame icons and Layer/Broiler badges; all pages switch automatically

### Layer Feed Phases
Pre Starter → Starter → Grower → Developer → Pre Layer → Pre Peak → Layer 1 → Layer 2

### Broiler Cycle Phases
Starter (Day 1–14) → Grower (Day 15–28) → Finisher (Day 29+)

### Database Schema
- `flocks` – Multi-flock support per farm; `bird_type` (layer/broiler), `target_harvest_weight_g`, `price_per_kg_live_weight_ugx`
- `daily_records` – Layer day-by-day tracking (unique per date)
- `broiler_daily_records` – Broiler day-by-day tracking: birds_alive, dead_birds_today, feed_consumed_kg, feed_cost_ugx, avg_live_weight_g, notes
- `expenses` – Categorized expenses
- `feed_ingredients` – Feed formulation data
- `egg_production` – Weekly actual egg records
- `vaccinations` – Vaccination schedule with done status

### Seeded Data
- Flock: 204 birds, started 2026-02-24, Stephens Poultry Farm
- Feed ingredients: 8 ingredients (Galdus Layer, KBC 30/35, KLC 5, Broken Maize, Maize Bran, Soya Cake, Sun Flower, Limestone/Shells)
- 35 historical expenses
- 28 daily records (first 4 weeks)
- 8 vaccination entries

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server. Routes live in `src/routes/`.

- Entry: `src/index.ts`
- App setup: `src/app.ts`
- Routes: flock, daily-records, broiler-records, expenses, feed-formulation, egg-production, vaccinations, summary

### `artifacts/chicken-tracker` (`@workspace/chicken-tracker`)

React + Vite frontend. Pages: dashboard, daily-records, broiler-daily, expenses, feed-formulation, egg-production, settings, flocks.

### `artifacts/poultry-mobile` (`@workspace/poultry-mobile`)

Expo React Native mobile app (SDK 54). Screens: Dashboard, Daily Records, Expenses, Reports, Feed Formula, Egg Production, Vaccinations, Settings. Role-based access via `contexts/auth-context.tsx`. Key packages: `expo-secure-store ~15.0.8`, `react-native-keyboard-controller 1.18.5`.

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL.

- `src/schema/flock.ts`
- `src/schema/daily-records.ts`
- `src/schema/expenses.ts`
- `src/schema/feed-formulation.ts`
- `src/schema/egg-production.ts`
- `src/schema/vaccinations.ts`

## Deployment

- **Hosting**: Replit only (no GitHub, no Render)
- **Database**: Replit built-in PostgreSQL (`DATABASE_URL` — managed automatically)

## Key Implementation Notes

- **Backend roles**: `"admin" | "manager" | "user"` — backend validates `["admin", "manager", "user"]`
- **Static file serving** (`app.ts`): Uses `fileURLToPath(import.meta.url)` to resolve path from bundle location — works in both Replit dev (`artifacts/api-server/dist/`) and Docker (`/app/artifacts/api-server/dist/`)
- **Vite config**: All Replit-specific plugins guarded by `process.env.REPL_ID !== undefined`
- **Currency**: UGX; egg tray = 30 eggs; `avgMarketEggPriceTray` default = 12,000 UGX
- **Auth**: Session-based with `connect-pg-simple`. Token stored in IndexedDB (`spf-auth-db`) for mobile
- **Offline**: PWA with IndexedDB-backed offline queue for daily records
