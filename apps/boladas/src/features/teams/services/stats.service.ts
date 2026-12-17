import { supabase } from "../../../shared/api/supabase/client";
import { parseMatchEvents } from "../../../shared/utils/matchFormatters";
import type { RawLineupPlayer, ServiceResult } from "./standings.service";

export type PlayerGoalStat = {
  playerId: string;
  playerName: string;
  isGuest: boolean;
  goals: number;
  ownGoals: number;
  gamesPlayed: number;
  goalsPerGame: number;
};

export type SideComparisonStat = {
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  avgGoals: number;
};

export type MatchScorerSummary = {
  key: string;
  playerName: string;
  team: "shirts" | "coletes";
  goals: number;
  isOwnGoal: boolean;
};

export type MatchStatEntry = {
  id: string;
  dateIso: string;
  shirtsScore: number;
  coletesScore: number;
  durationSeconds: number | null;
  ownGoalsCount: number;
  scorersSummary: MatchScorerSummary[];
};

export type TeamStatsSummary = {
  totalCompletedGames: number;
  totalGoals: number;
  averageGoalsPerGame: number;
  averageDurationSeconds: number | null;
  totalOwnGoals: number;
  topScorers: PlayerGoalStat[];
  teamComparison: {
    shirts: SideComparisonStat;
    coletes: SideComparisonStat;
  };
  recentMatches: MatchStatEntry[];
};

export type GameForStats = {
  id: string;
  status: string;
  shirts_score?: number | null;
  coletes_score?: number | null;
  shirtsScore?: number | null;
  coletesScore?: number | null;
  shirts_lineup?: RawLineupPlayer[];
  coletes_lineup?: RawLineupPlayer[];
  shirtsLineup?: RawLineupPlayer[];
  coletesLineup?: RawLineupPlayer[];
  duration_seconds?: number | null;
  durationSeconds?: number | null;
  match_events?: unknown;
  matchEvents?: unknown;
  scheduled_at?: string | null;
  scheduledAt?: string | null;
  completed_at?: string | null;
  completedAt?: string | null;
};

export const EMPTY_TEAM_STATS: TeamStatsSummary = {
  totalCompletedGames: 0,
  totalGoals: 0,
  averageGoalsPerGame: 0,
  averageDurationSeconds: null,
  totalOwnGoals: 0,
  topScorers: [],
  teamComparison: {
    shirts: { wins: 0, draws: 0, losses: 0, goals: 0, avgGoals: 0 },
    coletes: { wins: 0, draws: 0, losses: 0, goals: 0, avgGoals: 0 },
  },
  recentMatches: [],
};

function getOrCreatePlayer(
  playerMap: Map<string, PlayerGoalStat>,
  id: string,
  name: string,
  isGuest: boolean,
): PlayerGoalStat {
  const existing = playerMap.get(id);
  if (existing) return existing;

  const created: PlayerGoalStat = {
    playerId: id,
    playerName: name,
    isGuest,
    goals: 0,
    ownGoals: 0,
    gamesPlayed: 0,
    goalsPerGame: 0,
  };
  playerMap.set(id, created);
  return created;
}

/** Pure aggregator computing team KPIs, top scorers, side comparison, and match summaries. */
export function calculateTeamStatsFromGames(
  games: GameForStats[],
): TeamStatsSummary {
  const playerMap = new Map<string, PlayerGoalStat>();
  let totalCompletedGames = 0;
  let totalGoals = 0;
  let totalOwnGoals = 0;
  let durationSum = 0;
  let durationCount = 0;

  const shirtsSide = { wins: 0, draws: 0, losses: 0, goals: 0 };
  const coletesSide = { wins: 0, draws: 0, losses: 0, goals: 0 };
  const recentMatches: Array<MatchStatEntry & { sortTime: number }> = [];

  for (const game of games) {
    if (game.status !== "completed") continue;

    const shirtsScore = game.shirtsScore ?? game.shirts_score ?? null;
    const coletesScore = game.coletesScore ?? game.coletes_score ?? null;
    if (shirtsScore === null || coletesScore === null) continue;

    totalCompletedGames += 1;
    totalGoals += shirtsScore + coletesScore;
    shirtsSide.goals += shirtsScore;
    coletesSide.goals += coletesScore;

    if (shirtsScore > coletesScore) {
      shirtsSide.wins += 1;
      coletesSide.losses += 1;
    } else if (coletesScore > shirtsScore) {
      coletesSide.wins += 1;
      shirtsSide.losses += 1;
    } else {
      shirtsSide.draws += 1;
      coletesSide.draws += 1;
    }

    const rawDuration = game.durationSeconds ?? game.duration_seconds ?? null;
    const durationSeconds =
      typeof rawDuration === "number" && Number.isFinite(rawDuration) && rawDuration > 0
        ? Math.round(rawDuration)
        : null;
    if (durationSeconds !== null) {
      durationSum += durationSeconds;
      durationCount += 1;
    }

    const rawShirts = game.shirtsLineup ?? game.shirts_lineup;
    const rawColetes = game.coletesLineup ?? game.coletes_lineup;
    const shirtsLineup = Array.isArray(rawShirts) ? rawShirts : [];
    const coletesLineup = Array.isArray(rawColetes) ? rawColetes : [];
    const playedInMatch = new Set<string>();

    for (const player of [...shirtsLineup, ...coletesLineup]) {
      if (!player || typeof player !== "object") continue;
      const id = player.id || player.name || "desconhecido";
      const name = player.name?.trim() || "Jogador";
      const stat = getOrCreatePlayer(
        playerMap,
        id,
        name,
        Boolean(player.isGuest) || id.startsWith("guest-"),
      );
      if (!playedInMatch.has(id)) {
        playedInMatch.add(id);
        stat.gamesPlayed += 1;
      }
    }

    const events = parseMatchEvents(game.matchEvents ?? game.match_events);
    let matchOwnGoals = 0;
    const matchScorerMap = new Map<string, MatchScorerSummary>();

    for (const evt of events) {
      const isOwnGoal = evt.isOwnGoal === true;
      const rawName =
        typeof evt.playerName === "string"
          ? evt.playerName.replace(/\s*\(AG\)\s*$/i, "").trim()
          : undefined;
      const playerKey =
        typeof evt.playerId === "string" && evt.playerId
          ? evt.playerId
          : rawName;

      if (isOwnGoal) {
        totalOwnGoals += 1;
        matchOwnGoals += 1;
        if (playerKey) {
          const stat = getOrCreatePlayer(
            playerMap,
            playerKey,
            rawName || "Jogador",
            playerKey.startsWith("guest-"),
          );
          stat.ownGoals += 1;
        }
      } else if (playerKey) {
        const stat = getOrCreatePlayer(
          playerMap,
          playerKey,
          rawName || "Jogador",
          playerKey.startsWith("guest-"),
        );
        stat.goals += 1;
      }

      if (playerKey) {
        const team = evt.team === "coletes" ? "coletes" : "shirts";
        const summaryKey = `${team}:${playerKey}:${isOwnGoal ? "ag" : "g"}`;
        const existingSummary = matchScorerMap.get(summaryKey);
        if (existingSummary) {
          existingSummary.goals += 1;
        } else {
          const fallbackName = playerMap.get(playerKey)?.playerName || rawName || "Jogador";
          matchScorerMap.set(summaryKey, {
            key: summaryKey,
            playerName: fallbackName,
            team,
            goals: 1,
            isOwnGoal,
          });
        }
      }
    }

    const dateIso =
      game.scheduledAt ??
      game.scheduled_at ??
      game.completedAt ??
      game.completed_at ??
      "";
    const parsedTime = Date.parse(
      game.completedAt ?? game.completed_at ?? dateIso,
    );

    recentMatches.push({
      id: game.id,
      dateIso,
      shirtsScore,
      coletesScore,
      durationSeconds,
      ownGoalsCount: matchOwnGoals,
      scorersSummary: Array.from(matchScorerMap.values()).sort((a, b) => {
        if (a.team !== b.team) return a.team === "shirts" ? -1 : 1;
        if (a.isOwnGoal !== b.isOwnGoal) return a.isOwnGoal ? 1 : -1;
        return b.goals - a.goals;
      }),
      sortTime: Number.isNaN(parsedTime) ? 0 : parsedTime,
    });
  }

  const topScorers = Array.from(playerMap.values())
    .filter((player) => player.goals > 0)
    .map((player) => ({
      ...player,
      goalsPerGame:
        player.gamesPlayed > 0
          ? Number((player.goals / player.gamesPlayed).toFixed(2))
          : 0,
    }))
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.goalsPerGame !== a.goalsPerGame) return b.goalsPerGame - a.goalsPerGame;
      if (a.gamesPlayed !== b.gamesPlayed) return a.gamesPlayed - b.gamesPlayed;
      return a.playerName.localeCompare(b.playerName, "pt-PT", {
        sensitivity: "base",
      });
    });

  recentMatches.sort((a, b) => b.sortTime - a.sortTime);

  const averageGoalsPerGame =
    totalCompletedGames > 0
      ? Number((totalGoals / totalCompletedGames).toFixed(1))
      : 0;
  const averageDurationSeconds =
    durationCount > 0 ? Math.round(durationSum / durationCount) : null;

  return {
    totalCompletedGames,
    totalGoals,
    averageGoalsPerGame,
    averageDurationSeconds,
    totalOwnGoals,
    topScorers,
    teamComparison: {
      shirts: {
        ...shirtsSide,
        avgGoals:
          totalCompletedGames > 0
            ? Number((shirtsSide.goals / totalCompletedGames).toFixed(1))
            : 0,
      },
      coletes: {
        ...coletesSide,
        avgGoals:
          totalCompletedGames > 0
            ? Number((coletesSide.goals / totalCompletedGames).toFixed(1))
            : 0,
      },
    },
    recentMatches: recentMatches.map(({ sortTime: _sortTime, ...match }) => match),
  };
}

/** Fetches completed games for a team and aggregates statistics. */
export async function fetchTeamStats(
  teamId: string,
): Promise<ServiceResult<TeamStatsSummary>> {
  if (!supabase || !teamId) {
    return { data: EMPTY_TEAM_STATS, error: null };
  }

  const { data, error } = await supabase
    .from("games")
    .select(
      "id, team_id, status, shirts_score, coletes_score, shirts_lineup, coletes_lineup, duration_seconds, match_events, scheduled_at, completed_at",
    )
    .eq("team_id", teamId)
    .eq("status", "completed");

  if (error) {
    return { data: EMPTY_TEAM_STATS, error: error.message };
  }

  return {
    data: calculateTeamStatsFromGames((data ?? []) as GameForStats[]),
    error: null,
  };
}
