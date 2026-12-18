# ADR-023: Match Duration, Real-Time Goal Timeline, Collapsible Past Games, Dynamic Form Stats, and Landscape Pitch-Side Tracker

## Context
Following real user testing of the convocation-to-game flow and pitch-side live tracker, five crucial improvements were identified:
1. **Dynamic Form Stats Recalculation**: During team assembly (`/games/new/:id`), dragging players or clicking "Sortear" did not dynamically recalculate the team statistical comparison (Points, Win %, xG, xGA).
2. **Prioritizing Upcoming Scheduled Games**: Past completed matches cluttered the games screen, pushing active/upcoming scheduled matches down. The "Próximo" tag was not clearly prioritizing the next upcoming kickoff.
3. **Match Duration Tracking**: Completed games did not indicate how long the match lasted.
4. **Real-Time Goal Events Timeline**: When using the live match tracker, goals were recorded as aggregate counts without storing the sequence, elapsed match time, and minute of each goal.
5. **Landscape Fullscreen Broadcast Player**: The live match modal needed a broadcast-inspired, stadium scoreboard UI tailored for landscape orientation and full-screen pitch-side monitoring.

## Decision
1. **Dynamic Statistics Aggregate in GameFormContext**:
   - Implemented `calculateTeamAggregate` computing total Points, average Win %, average goals scored, and average goals conceded per team (updated in ADR-024 to source real completed-game metrics via `games.service.ts` with neutral `0` fallback).
   - Connected `teamStats` to React dependencies `[teamPlayers.shirts, teamPlayers.coletes, playerMetrics]`, enabling instant real-time recalculation on any drag-and-drop or shuffle event.
2. **Scheduled Games Hierarchy & Collapsible Past Games**:
   - Split matches in `GamesSection.tsx` into `scheduledGames` (ordered chronologically by kickoff) and `completedGames`.
   - Placed completed matches inside a collapsible `<details>` expander (`📜 Jogos Anteriores (X)`), keeping the screen clean and focused on active/upcoming games.
   - The first upcoming scheduled game receives the prominent `Próximo` badge.
3. **Database Schema & Worker API for Duration & Events**:
   - Added `duration_seconds integer default null` and `match_events jsonb default '[]'::jsonb` to `public.games`.
   - Updated `record_game_result` stored procedure and Worker API `handleRecordGameResult` to persist match duration and chronological goal events.
   - Updated `list_visible_games` to expose `duration_seconds` and `match_events`.
4. **Single Mobile-Horizontal Pitch-Side Tracker (`LiveMatchModal.tsx`, `PreGamePanel.tsx`, `PostMatchScreen.tsx`) — Redesigned Phase 1 & Phase 2**:
   - **Scheduled Game Card (`GamesSection.tsx`)**: Separated the `💤` (`Dispensar jogo`) button to the top-right corner of the card; kept bottom actions as secondary `Registar resultado` + primary 1-tap `⚽ Jogar`.
   - **Pre-Game Confirmation Panel (`PreGamePanel.tsx`)**: Opens on `⚽ Jogar` (with `Cancelar` abort) allowing selection of format (`5x5` default with capacity `10`, or `6x6` with capacity `12`, available only when `totalPlayers >= 12`). Substitution whistles are enabled only when `totalPlayers > capacity` (substitutes present), defaulting to `true` when enabled with frequency options (`1 min`, `2 min` [default], `3 min`, `5 min`).
   - **Single Mobile-Horizontal Shell (`~844×390`)**: Removed both portrait/vertical mode and wide desktop mode during live play. Live play renders cleanly using the app's theme tokens (`--bg-app`, `--bg-surface`, `--text-primary`) inside a compact `844×390`-proportioned horizontal frame with a minimal centered scoreboard (`👕 X – Y 🦺`) and timer directly underneath (no top-bar badges or window controls), requesting fullscreen and `screen.orientation.lock("landscape")` safely on mobile start.
   - **Direct Player-Only Goal Gestures (`PlayerActionRow.tsx`)**: Removed `＋ GOLO` selection mode and anonymous/"Sem marcador" goals during live play—every goal must be attributed to a player. While running, **Tap** on a player row registers a normal goal for that player's team, and **Slide inward toward center** (`≥50px` pointer drag: right `→` on Camisolas, left `←` on Coletes) registers an Own Goal (`AG`) for the opposing team, with a 3-second `Desfazer` toast.
   - **Horizontal Timeline & Circular Whistle Control (`MatchTimeline.tsx`, `WhistleButton.tsx`)**: Bottom bar combines a clean chronological horizontal timeline (with whistle checkpoint ticks and double-tap/double-click goal removal guarded by a single-tap `"2x toque para anular"` hint) and a circular referee whistle SVG icon button (`1 tap` = Pause/Resume, `2s long press` with circular progress ring = End Match).
   - **Portrait Post-Match Final Screen (`PostMatchScreen.tsx`, `ScoreEvolutionChart.tsx`)**: Appears in portrait mode (`max-w-[430px]`, releasing fullscreen/orientation lock) after the 2s whistle long press before saving, ordered top-to-bottom: final score card, score evolution step-line SVG chart, editable goals & scorers (change scorer from lineups without anonymous goals, toggle normal vs `AG`, add missed player goal, remove goal), 1-MVP selection with an MVP Photo Mode UI placeholder (`📷 Modo Foto`), and a bottom-anchored `🏁 Confirmar e Gravar Resultado` action (persisting scores, duration, events, and MVP fields via `record_game_result`).
   - **Phase 2 MVP Persistence, Completed Cards & Standings Bonus**:
     - Added `mvp_player_id text`, `mvp_player_name text`, and `mvp_photo_url text` to `public.games`, extending `record_game_result` and `list_visible_games` (`20261218180500_add_game_mvp.sql`) and Worker API (`GET /games`, `PUT /games/:id/result`).
     - Completed game cards in `GamesSection.tsx` display the `🏆 MVP do Jogo` highlight and the MVP photo when `mvpPhotoUrl` is present.
     - `standings.service.ts` awards `+1` bonus point per match MVP (`mvpCount`) and `StandingsPage.tsx` surfaces MVP counts on podium cards and leaderboard rows.
   - Displays match duration badge (`⏱️ X min`) and goal chips on completed game cards.

## Consequences
- Pitch-side managers have a dedicated, tactile, full-screen digital scoreboard that feels like a real sports broadcast controller.
- All goals are captured with precise match timestamps and displayed both in the live feed and in the historical match record.
- The games page remains clean and organized, with past matches collapsed by default and upcoming matches front-and-center.
