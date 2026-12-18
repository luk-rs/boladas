import { useMemo, useState } from "react";
import type { GameLineupPlayer, GoalEvent } from "../../types";
import { ScoreEvolutionChart } from "./ScoreEvolutionChart";
import {
  buildRosterEntries,
  computeScoresFromEvents,
  formatTimer,
  getInitials,
  stripOwnGoalSuffix,
  type MatchRosterEntry,
  type MatchTeam,
} from "./types";

export type PostMatchScreenProps = {
  teamName: string;
  elapsedSeconds: number;
  shirtsLineup: GameLineupPlayer[];
  coletesLineup: GameLineupPlayer[];
  goalEvents: GoalEvent[];
  mvpPlayerKey: string | null;
  submitting: boolean;
  error: string | null;
  onChangeGoalEvents: (nextEvents: GoalEvent[]) => void;
  onSelectMvp: (playerKey: string | null) => void;
  onBackToLive: () => void;
  onSaveMatch: () => void;
};

function findRosterKeyForGoal(
  evt: GoalEvent,
  roster: MatchRosterEntry[],
): string {
  if (evt.playerId) {
    const byId = roster.find((entry) => entry.player.id === evt.playerId);
    if (byId) return byId.key;
  }
  const cleanName = stripOwnGoalSuffix(evt.playerName);
  if (cleanName) {
    const byName = roster.find(
      (entry) => entry.displayName.toLowerCase() === cleanName.toLowerCase(),
    );
    if (byName) return byName.key;
  }
  return roster[0]?.key ?? "";
}

function creditedTeamForGoal(playerTeam: MatchTeam, isOwnGoal: boolean): MatchTeam {
  if (!isOwnGoal) return playerTeam;
  return playerTeam === "shirts" ? "coletes" : "shirts";
}

export function PostMatchScreen({
  teamName,
  elapsedSeconds,
  shirtsLineup,
  coletesLineup,
  goalEvents,
  mvpPlayerKey,
  submitting,
  error,
  onChangeGoalEvents,
  onSelectMvp,
  onBackToLive,
  onSaveMatch,
}: PostMatchScreenProps) {
  const roster = useMemo(
    () => buildRosterEntries(shirtsLineup, coletesLineup),
    [shirtsLineup, coletesLineup],
  );

  const [newGoalPlayerKey, setNewGoalPlayerKey] = useState<string>(
    () => roster[0]?.key ?? "",
  );
  const [newGoalIsOwn, setNewGoalIsOwn] = useState(false);

  const { shirtsScore, coletesScore } = useMemo(
    () => computeScoresFromEvents(goalEvents),
    [goalEvents],
  );

  const goalsByRosterKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const evt of goalEvents) {
      if (evt.isOwnGoal) continue;
      const key = findRosterKeyForGoal(evt, roster);
      if (key) {
        map[key] = (map[key] || 0) + 1;
      }
    }
    return map;
  }, [goalEvents, roster]);

  const handleScorerChange = (goalId: string, nextRosterKey: string) => {
    const entry = roster.find((item) => item.key === nextRosterKey);
    if (!entry) return;

    onChangeGoalEvents(
      goalEvents.map((evt) => {
        if (evt.id !== goalId) return evt;
        const isOwn = Boolean(evt.isOwnGoal);
        return {
          ...evt,
          team: creditedTeamForGoal(entry.team, isOwn),
          playerId: entry.player.id,
          playerName: isOwn ? `${entry.displayName} (AG)` : entry.displayName,
        };
      }),
    );
  };

  const handleToggleOwnGoal = (goalId: string) => {
    onChangeGoalEvents(
      goalEvents.map((evt) => {
        if (evt.id !== goalId) return evt;
        const key = findRosterKeyForGoal(evt, roster);
        const entry = roster.find((item) => item.key === key);
        const nextIsOwn = !evt.isOwnGoal;
        const baseName =
          entry?.displayName ?? stripOwnGoalSuffix(evt.playerName) ?? "Jogador";
        const nextTeam = entry
          ? creditedTeamForGoal(entry.team, nextIsOwn)
          : evt.team === "shirts"
            ? "coletes"
            : "shirts";

        return {
          ...evt,
          isOwnGoal: nextIsOwn,
          team: nextTeam,
          playerName: nextIsOwn ? `${baseName} (AG)` : baseName,
        };
      }),
    );
  };

  const handleRemoveGoal = (goalId: string) => {
    onChangeGoalEvents(goalEvents.filter((evt) => evt.id !== goalId));
  };

  const handleAddMissedGoal = () => {
    const entry = roster.find((item) => item.key === newGoalPlayerKey) ?? roster[0];
    if (!entry) return;

    const minute = Math.max(1, Math.floor(elapsedSeconds / 60) + 1);
    const added: GoalEvent = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      team: creditedTeamForGoal(entry.team, newGoalIsOwn),
      elapsedSeconds,
      timeLabel: formatTimer(elapsedSeconds),
      minute,
      playerId: entry.player.id,
      playerName: newGoalIsOwn
        ? `${entry.displayName} (AG)`
        : entry.displayName,
      isOwnGoal: newGoalIsOwn,
    };
    onChangeGoalEvents([...goalEvents, added]);
    setNewGoalIsOwn(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="postmatch-title"
      className="flex h-full w-full flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* 1. Portrait Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-2">
        <button
          type="button"
          onClick={onBackToLive}
          disabled={submitting}
          className="rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] shadow-sm hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          ← Voltar
        </button>
        <div className="text-right min-w-0">
          <h2 id="postmatch-title" className="text-sm font-bold truncate">
            {teamName}
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)] font-mono">
            {formatTimer(elapsedSeconds)} · {goalEvents.length} golo{goalEvents.length === 1 ? "" : "s"}
          </p>
        </div>
      </header>

      {/* Scrollable Portrait Content */}
      <main className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
        {/* 1b. Final Score Card */}
        <section className="rounded-2xl bg-[var(--bg-surface)] px-4 py-4 shadow-sm flex items-center justify-center gap-6 font-mono text-3xl font-bold tabular-nums">
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-xs font-sans font-semibold text-[var(--text-secondary)]">
              👕 Camisolas
            </span>
            <span className="text-primary-600 dark:text-primary-400">
              {shirtsScore}
            </span>
          </div>
          <span className="text-lg text-[var(--text-secondary)]">–</span>
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-xs font-sans font-semibold text-[var(--text-secondary)]">
              🦺 Coletes
            </span>
            <span className="text-amber-600 dark:text-amber-400">
              {coletesScore}
            </span>
          </div>
        </section>

        {/* 2. Score Evolution Chart */}
        <ScoreEvolutionChart
          goalEvents={goalEvents}
          elapsedSeconds={elapsedSeconds}
        />

        {/* 3. Editable Goals & Scorers */}
        <section className="space-y-2">
          <h3 className="ui-caption px-1">Marcadores & Edição</h3>

          {goalEvents.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-secondary)] shadow-sm italic">
              Sem golos registados (0 – 0).
            </div>
          ) : (
            <div className="space-y-1.5">
              {goalEvents.map((evt, index) => {
                const selectedKey = findRosterKeyForGoal(evt, roster);
                const isShirts = evt.team === "shirts";
                return (
                  <div
                    key={evt.id}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 text-xs shadow-sm"
                  >
                    <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)] shrink-0 w-7">
                      {evt.minute}&apos;
                    </span>
                    <span
                      className="text-sm shrink-0"
                      title={isShirts ? "Golo Camisolas" : "Golo Coletes"}
                    >
                      {isShirts ? "👕" : "🦺"}
                    </span>
                    <select
                      aria-label={`Marcador do golo ${index + 1}`}
                      value={selectedKey}
                      onChange={(e) => handleScorerChange(evt.id, e.target.value)}
                      disabled={roster.length === 0}
                      className="flex-1 min-w-0 rounded-lg bg-[var(--bg-app)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-primary-500"
                    >
                      {roster.map((entry) => (
                        <option key={entry.key} value={entry.key}>
                          {entry.team === "shirts" ? "👕" : "🦺"} {entry.displayName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleToggleOwnGoal(evt.id)}
                      aria-pressed={Boolean(evt.isOwnGoal)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold shrink-0 transition-colors ${
                        evt.isOwnGoal
                          ? "bg-rose-600 text-white"
                          : "bg-[var(--bg-app)] text-[var(--text-secondary)]"
                      }`}
                      title="Alternar entre golo normal e autogolo (AG)"
                    >
                      {evt.isOwnGoal ? "AG" : "Normal"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveGoal(evt.id)}
                      aria-label={`Remover golo ${index + 1}`}
                      className="rounded-lg px-1.5 py-1 text-xs font-bold text-[var(--text-secondary)] hover:text-rose-600 shrink-0"
                      title="Remover golo"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Missed Goal (Always requires picking a player) */}
          <div className="flex items-center gap-1.5 pt-1">
            <select
              aria-label="Selecionar jogador para adicionar golo"
              value={newGoalPlayerKey}
              onChange={(e) => setNewGoalPlayerKey(e.target.value)}
              disabled={roster.length === 0}
              className="flex-1 min-w-0 rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-sm focus:outline-none focus:ring-1 focus:ring-primary-500"
            >
              {roster.length === 0 ? (
                <option value="">Sem jogadores no plantel</option>
              ) : (
                roster.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.team === "shirts" ? "👕" : "🦺"} {entry.displayName}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => setNewGoalIsOwn((prev) => !prev)}
              aria-pressed={newGoalIsOwn}
              className={`rounded-xl px-2.5 py-2 text-[11px] font-bold shrink-0 shadow-sm ${
                newGoalIsOwn
                  ? "bg-rose-600 text-white"
                  : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
              title="Marcar novo golo como autogolo"
            >
              AG
            </button>
            <button
              type="button"
              onClick={handleAddMissedGoal}
              disabled={roster.length === 0}
              className="rounded-xl bg-primary-600 hover:bg-primary-500 px-3 py-2 text-xs font-semibold text-white shrink-0 shadow-sm active:scale-95 disabled:opacity-40"
            >
              + Golo
            </button>
          </div>
        </section>

        {/* 4. MVP Election + Photo Placeholder */}
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="ui-caption">🏆 Eleger MVP do Jogo</h3>
            <span className="text-[11px] text-[var(--text-secondary)]">
              {mvpPlayerKey ? "1 selecionado" : "Opcional"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {roster.map((entry) => {
              const selected = mvpPlayerKey === entry.key;
              const goals = goalsByRosterKey[entry.key] ?? 0;
              return (
                <button
                  key={entry.key}
                  type="button"
                  data-testid={`mvp-option-${entry.key}`}
                  aria-pressed={selected}
                  onClick={() => onSelectMvp(selected ? null : entry.key)}
                  className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left text-xs shadow-sm transition-transform active:scale-95 ${
                    selected
                      ? "bg-amber-500 text-slate-950 font-bold"
                      : "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                        selected
                          ? "bg-slate-950/15 text-slate-950"
                          : entry.team === "shirts"
                            ? "bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                      }`}
                    >
                      {getInitials(entry.displayName)}
                    </span>
                    <span className="truncate font-medium">{entry.displayName}</span>
                  </div>
                  <span className="shrink-0 text-[11px]">
                    {selected ? "🏆" : goals > 0 ? `⚽${goals}` : ""}
                  </span>
                </button>
              );
            })}
          </div>

          {/* MVP Photo Mode Placeholder (Phase 2) */}
          <div className="rounded-xl border border-dashed border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-secondary)] truncate">
              Foto do MVP (em breve)
            </span>
            <button
              type="button"
              disabled
              className="rounded-lg bg-[var(--bg-app)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] cursor-not-allowed shrink-0"
            >
              📷 Modo Foto
            </button>
          </div>
        </section>
      </main>

      {/* 5. Bottom Sticky Confirmation Footer */}
      <footer className="shrink-0 bg-[var(--bg-surface)] border-t border-[var(--border-color)] px-4 py-3 space-y-2">
        {error && (
          <p className="text-center text-xs font-semibold text-rose-600 dark:text-rose-300">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={onSaveMatch}
          disabled={submitting}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 px-4 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-60"
        >
          <span>{submitting ? "A gravar..." : "🏁 Confirmar e Gravar Resultado"}</span>
        </button>
      </footer>
    </div>
  );
}
