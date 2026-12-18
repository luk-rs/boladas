import type { GameLineupPlayer, GoalEvent } from "../../types";

export type MatchFormat = "5x5" | "6x6";
export type WhistleFrequencyMinutes = 1 | 2 | 3 | 5;
export type LiveMatchPhase = "pregame" | "live" | "postmatch";
export type MatchTeam = "shirts" | "coletes";

export const MATCH_FORMAT_CAPACITY: Record<MatchFormat, number> = {
  "5x5": 10,
  "6x6": 12,
};

export const WHISTLE_FREQUENCIES: WhistleFrequencyMinutes[] = [1, 2, 3, 5];

export type PersistedLiveMatchState = {
  phase?: LiveMatchPhase;
  gameMode?: MatchFormat;
  whistlesEnabled?: boolean;
  whistleFrequencyMinutes?: WhistleFrequencyMinutes;
  elapsedSeconds?: number;
  isRunning?: boolean;
  goalEvents?: GoalEvent[];
  mvpPlayerKey?: string | null;
};

export type MatchRosterEntry = {
  key: string;
  team: MatchTeam;
  player: GameLineupPlayer;
  displayName: string;
};

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getInitials(name?: string): string {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getPlayerKey(
  player: GameLineupPlayer,
  team: MatchTeam,
  index: number,
): string {
  if (player.id) return player.id;
  if (player.name) return `${team}:${player.name}`;
  return `${team}:slot-${index}`;
}

export function stripOwnGoalSuffix(name?: string): string {
  return (name ?? "").replace(/\s*\(AG\)\s*$/, "").trim();
}

export function buildRosterEntries(
  shirtsLineup: GameLineupPlayer[],
  coletesLineup: GameLineupPlayer[],
): MatchRosterEntry[] {
  const toEntries = (
    lineup: GameLineupPlayer[],
    team: MatchTeam,
  ): MatchRosterEntry[] =>
    lineup.map((player, index) => ({
      key: getPlayerKey(player, team, index),
      team,
      player,
      displayName: player.name?.trim() || `Jogador ${index + 1}`,
    }));

  return [
    ...toEntries(shirtsLineup, "shirts"),
    ...toEntries(coletesLineup, "coletes"),
  ];
}

export function computeScoresFromEvents(goalEvents: GoalEvent[]): {
  shirtsScore: number;
  coletesScore: number;
} {
  let shirtsScore = 0;
  let coletesScore = 0;
  for (const evt of goalEvents) {
    if (evt.team === "shirts") shirtsScore += 1;
    else coletesScore += 1;
  }
  return { shirtsScore, coletesScore };
}
