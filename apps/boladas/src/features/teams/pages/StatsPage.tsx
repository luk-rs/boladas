import { useEffect, useState } from "react";
import { PageScaffold } from "../../../shared/layout/PageScaffold";
import { SectionShell } from "../../../shared/layout/SectionShell";
import { SurfaceTile } from "../../../shared/layout/SurfaceTile";
import { formatDurationLabel } from "../../../shared/utils/matchFormatters";
import { useAuth } from "../../auth/useAuth";
import { getPlayerAvatar } from "../../team-scope/constants";
import { useTeamScopeContext } from "../../team-scope/context/TeamScopeContext";
import { formatSchedule } from "../../games/utils";
import {
  EMPTY_TEAM_STATS,
  fetchTeamStats,
  type TeamStatsSummary,
} from "../services/stats.service";

export function StatsPage() {
  const { sessionUserId } = useAuth();
  const {
    state: { memberships, activeTeamId },
  } = useTeamScopeContext();

  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    activeTeamId || memberships[0]?.teamId || "",
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TeamStatsSummary>(EMPTY_TEAM_STATS);

  useEffect(() => {
    if (activeTeamId) {
      setSelectedTeamId(activeTeamId);
    } else if (memberships[0]?.teamId) {
      setSelectedTeamId((prev) => prev || memberships[0].teamId);
    }
  }, [activeTeamId, memberships]);

  useEffect(() => {
    if (!selectedTeamId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    fetchTeamStats(selectedTeamId)
      .then((result) => {
        if (!isMounted) return;
        if (result.error) {
          setError(result.error);
        } else {
          setData(result.data);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setError("Falha ao carregar estatísticas.");
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedTeamId]);

  const activeMembership =
    memberships.find((m) => m.teamId === selectedTeamId) || memberships[0];
  const {
    totalCompletedGames,
    totalGoals,
    averageGoalsPerGame,
    averageDurationSeconds,
    totalOwnGoals,
    topScorers,
    teamComparison,
    recentMatches,
  } = data;

  const avgDurationText = formatDurationLabel(averageDurationSeconds) ?? "—";
  const shirtsGoalsPct =
    totalGoals > 0 ? Math.round((teamComparison.shirts.goals / totalGoals) * 100) : 50;

  return (
    <PageScaffold title="Estatísticas" className="space-y-5">
      {memberships.length > 1 && (
        <section className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
          {memberships.map((membership) => {
            const isSelected = membership.teamId === selectedTeamId;
            return (
              <button
                key={membership.teamId}
                type="button"
                onClick={() => setSelectedTeamId(membership.teamId)}
                className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-primary-600 text-white shadow-sm"
                    : "border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {membership.teamName}
              </button>
            );
          })}
        </section>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            A calcular estatísticas...
          </p>
        </div>
      ) : error ? (
        <SurfaceTile
          variant="danger"
          className="p-4 text-center text-sm text-rose-600 dark:text-rose-400"
        >
          {error}
        </SurfaceTile>
      ) : totalCompletedGames === 0 ? (
        <SectionShell
          title={
            activeMembership?.teamName
              ? `Equipa: ${activeMembership.teamName}`
              : "Estatísticas"
          }
          variant="strong"
          bodyClassName="mt-3"
        >
          <SurfaceTile variant="dashed" className="p-6 text-center">
            <span className="text-3xl" aria-hidden>
              📊
            </span>
            <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
              Ainda sem jogos concluídos
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Assim que os gestores registarem os resultados dos jogos, as estatísticas de marcadores, equipas e histórico vão aparecer aqui.
            </p>
          </SurfaceTile>
        </SectionShell>
      ) : (
        <>
          {/* Overview KPIs */}
          <div className="grid grid-cols-2 gap-2">
            <SurfaceTile variant="strong" className="p-3 text-center">
              <p className="text-lg font-bold text-primary-600 dark:text-primary-400">
                {totalCompletedGames}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Jogos concluídos
              </p>
            </SurfaceTile>
            <SurfaceTile variant="strong" className="p-3 text-center">
              <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {totalGoals}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Golos totais
              </p>
            </SurfaceTile>
            <SurfaceTile variant="strong" className="p-3 text-center">
              <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                {averageGoalsPerGame.toFixed(1)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Média golos/jogo
              </p>
            </SurfaceTile>
            <SurfaceTile variant="strong" className="p-3 text-center">
              <p className="text-lg font-bold text-amber-600 dark:text-amber-400">
                {avgDurationText}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                Duração média
              </p>
            </SurfaceTile>
          </div>

          {/* Camisolas vs Coletes Comparison */}
          <SectionShell
            title="Camisolas vs Coletes"
            variant="strong"
            bodyClassName="mt-3 space-y-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <SurfaceTile variant="soft" className="p-3 text-center">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  👕 Camisolas
                </p>
                <p className="mt-1.5 text-xl font-extrabold text-primary-600 dark:text-primary-400">
                  {teamComparison.shirts.wins}V · {teamComparison.shirts.draws}E
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {teamComparison.shirts.goals}{" "}
                  {teamComparison.shirts.goals === 1 ? "golo" : "golos"} (
                  {teamComparison.shirts.avgGoals.toFixed(1)}/jogo)
                </p>
              </SurfaceTile>
              <SurfaceTile variant="soft" className="p-3 text-center">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  🦺 Coletes
                </p>
                <p className="mt-1.5 text-xl font-extrabold text-amber-600 dark:text-amber-400">
                  {teamComparison.coletes.wins}V · {teamComparison.coletes.draws}E
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {teamComparison.coletes.goals}{" "}
                  {teamComparison.coletes.goals === 1 ? "golo" : "golos"} (
                  {teamComparison.coletes.avgGoals.toFixed(1)}/jogo)
                </p>
              </SurfaceTile>
            </div>

            {totalGoals > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
                  <span>👕 {shirtsGoalsPct}% dos golos</span>
                  <span>{100 - shirtsGoalsPct}% dos golos 🦺</span>
                </div>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-amber-500/30">
                  <div
                    className="h-full bg-primary-500 transition-all"
                    style={{ width: `${shirtsGoalsPct}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 transition-all"
                    style={{ width: `${100 - shirtsGoalsPct}%` }}
                  />
                </div>
              </div>
            )}
          </SectionShell>

          {/* Top Scorers */}
          <SectionShell
            title="Melhores Marcadores"
            variant="strong"
            bodyClassName="mt-3 space-y-2"
          >
            {topScorers.length === 0 ? (
              <SurfaceTile variant="dashed" className="p-4 text-center text-xs text-[var(--text-secondary)]">
                Ainda não existem golos atribuídos a jogadores nos jogos concluídos.
              </SurfaceTile>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)]">
                <div className="grid grid-cols-[2rem_1fr_2.2rem_3rem_2.6rem] items-center gap-1 border-b border-[var(--border-color)] bg-[var(--bg-app)]/80 px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  <span className="text-center">#</span>
                  <span>Jogador</span>
                  <span className="text-center" title="Jogos disputados">J</span>
                  <span className="text-center" title="Golos por jogo">G/J</span>
                  <span className="text-right pr-1" title="Golos marcados">⚽</span>
                </div>
                <div className="divide-y divide-[var(--border-color)]">
                  {topScorers.map((player, index) => {
                    const isSelf = player.playerId === sessionUserId;
                    const rank = index + 1;
                    return (
                      <div
                        key={player.playerId}
                        className={`grid grid-cols-[2rem_1fr_2.2rem_3rem_2.6rem] items-center gap-1 px-2 py-2.5 text-xs transition-colors ${
                          isSelf
                            ? "bg-primary-500/10 font-medium"
                            : "hover:bg-[var(--bg-app)]/40"
                        }`}
                      >
                        <span className="text-center font-bold text-[var(--text-secondary)]">
                          {rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank}
                        </span>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="text-sm shrink-0" aria-hidden>
                            {getPlayerAvatar(player.playerId, index)}
                          </span>
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {player.playerName}
                          </span>
                          {isSelf && (
                            <span className="shrink-0 rounded bg-primary-100 px-1 py-0.5 text-[9px] font-bold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                              Tu
                            </span>
                          )}
                          {player.isGuest && (
                            <span className="shrink-0 rounded bg-slate-200 px-1 py-0.5 text-[9px] text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                              Conv.
                            </span>
                          )}
                        </div>
                        <span className="text-center text-[var(--text-secondary)]">
                          {player.gamesPlayed}
                        </span>
                        <span className="text-center font-mono text-[11px] text-[var(--text-secondary)]">
                          {player.gamesPlayed > 0 ? player.goalsPerGame.toFixed(2) : "—"}
                        </span>
                        <span className="text-right pr-1 font-bold text-base tabular-nums text-emerald-600 dark:text-emerald-400">
                          {player.goals}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {totalOwnGoals > 0 && (
              <p className="px-1 text-[11px] text-[var(--text-secondary)]">
                Nota: {totalOwnGoals}{" "}
                {totalOwnGoals === 1
                  ? "autogolo registado não é contabilizado"
                  : "autogolos registados não são contabilizados"}{" "}
                na tabela de melhores marcadores.
              </p>
            )}
          </SectionShell>

          {/* Recent Matches */}
          <SectionShell
            title={`Jogos Recentes (${recentMatches.length})`}
            variant="strong"
            bodyClassName="mt-3 space-y-2.5"
          >
            {recentMatches.map((match) => {
              const { dateLabel } = formatSchedule(match.dateIso);
              const durationLabel = formatDurationLabel(match.durationSeconds);

              return (
                <SurfaceTile key={match.id} variant="soft" className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {dateLabel}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {match.ownGoalsCount > 0 && (
                        <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          {match.ownGoalsCount} AG
                        </span>
                      )}
                      {durationLabel && (
                        <span className="rounded-full border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                          ⏱️ {durationLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-3 rounded-xl bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-color)]">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      👕 Camisolas
                    </span>
                    <span className="text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                      {match.shirtsScore} – {match.coletesScore}
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Coletes 🦺
                    </span>
                  </div>

                  {match.scorersSummary.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {match.scorersSummary.map((scorer) => (
                        <span
                          key={scorer.key}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            scorer.isOwnGoal
                              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                              : scorer.team === "shirts"
                                ? "bg-primary-500/10 text-primary-700 dark:text-primary-300"
                                : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          <span>{scorer.team === "shirts" ? "👕" : "🦺"}</span>
                          <span>
                            {scorer.playerName}
                            {scorer.isOwnGoal ? " (AG)" : ""}
                            {scorer.goals > 1 ? ` ×${scorer.goals}` : ""}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </SurfaceTile>
              );
            })}
          </SectionShell>
        </>
      )}
    </PageScaffold>
  );
}
