# ADR-024: Team Statistics Page and Real Goal Analytics

## Status

Accepted

## Date

2026-12-17

## Context

Following ADR-018 (Season Standings) and ADR-023 (Match Duration and Goal Events Timeline), three analytics gaps remained in the application:
1. **Team Statistics Page (`/stats`)**: The `/stats` route was disabled (`disabled: true`) in `AppShell.tsx`, and `StatsPage.tsx` rendered an `"Em breve"` placeholder.
2. **Profile Goal Metrics**: `ProfilePage.tsx` displayed static `"—"` placeholders for player goal averages (`xG` / `xG Eq.`) instead of computing real goal averages from completed games and `match_events`.
3. **Pre-Match Team Assembly Metrics**: `GameFormContext.tsx` computed team comparison metrics (`Pontos totais`, `% médio de vitórias`, goal averages) using a deterministic name/ID hash instead of real completed-game statistics.

## Decision

### 1. Dedicated Team Statistics Service and Mobile-First UI

- Added `apps/boladas/src/features/teams/services/stats.service.ts` following vertical-slice and architecture boundaries (`supabase.from` strictly inside `/services/`):
  - `calculateTeamStatsFromGames(games)`: pure function calculating overview KPIs (completed games, total goals, average goals/game, average duration in seconds), Camisolas vs Coletes side comparison (wins, draws, goals, goals/game), top scorers ranked from `match_events` (excluding `isOwnGoal === true`, while surfacing own goals separately without inflating scorer totals), and recent match summaries with scorers and duration badges.
  - `fetchTeamStats(teamId)`: fetches completed games with `duration_seconds` and `match_events` for the selected team.
- Implemented `apps/boladas/src/features/teams/pages/StatsPage.tsx` consistent with `StandingsPage.tsx` (`PageScaffold`, `SectionShell`, `SurfaceTile`, multi-team selector, friendly empty state, `Tu` and `Conv.` badges, dark/light support) and enabled `/stats` in `AppShell.tsx`.

### 2. Real Goal Metrics in Profile and Game Form

- Updated `profile.service.ts` to select `match_events` on completed games and compute `goalsPerGame` (`match_events` where `playerId === sessionUserId && !isOwnGoal`, divided by `completedGamesPlayed`) and `teamGoalsPerGame` (team goals scored per completed match played). `ProfilePage.tsx` displays `Golos/J` and `Golos Eq.`, preserving `"—"` when `completedGamesPlayed === 0`.
- Added `fetchTeamPlayerMetricsByConvocation` in `games.service.ts` (reusing `calculateStandingsFromGames`) and updated `GameFormContext.tsx` to aggregate real completed-game player metrics with a neutral `0` fallback for players or guests without match history.

### 3. Local Supabase Configuration and Seed Data

- Updated `supabase/config.toml` from deprecated `[inbucket]` to `[local_smtp]` for Supabase CLI v3.x compatibility.
- Updated `supabase/seed.sql` so seeded completed games include realistic `duration_seconds` and `match_events` aligned with final scores and lineups.

## Consequences

### Positive
- Completes the end-to-end analytics loop from live match goal tracking to individual profile stats, pre-match team balancing, and team-wide statistics.
- Zero database schema changes required; all metrics derive directly from `games` (`shirts_score`, `coletes_score`, `duration_seconds`, `match_events`, `shirts_lineup`, `coletes_lineup`).

### Negative
- Client-side aggregation runs per team over completed matches; remains sub-millisecond for amateur squad season sizes (10–100 games), as noted in ADR-018.
