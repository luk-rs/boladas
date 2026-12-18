import { useEffect, useMemo, useRef, useState } from "react";
import type { Game, GameLineupPlayer, GameResultScores, GoalEvent } from "../types";
import { formatSchedule } from "../utils";
import {
  playVuvuzela,
  playWhistleEnd,
  playWhistlePause,
  playWhistleStart,
} from "../utils/soundEffects";
import { MatchTimeline } from "./live-match/MatchTimeline";
import { PlayerActionRow } from "./live-match/PlayerActionRow";
import { PostMatchScreen } from "./live-match/PostMatchScreen";
import { PreGamePanel } from "./live-match/PreGamePanel";
import { WhistleButton } from "./live-match/WhistleButton";
import {
  MATCH_FORMAT_CAPACITY,
  buildRosterEntries,
  computeScoresFromEvents,
  formatTimer,
  getPlayerKey,
  stripOwnGoalSuffix,
  type LiveMatchPhase,
  type MatchFormat,
  type MatchTeam,
  type PersistedLiveMatchState,
  type WhistleFrequencyMinutes,
} from "./live-match/types";

export type LiveMatchModalProps = {
  game: Game | null;
  isOpen: boolean;
  onClose: () => void;
  onFinishMatch: (scores: GameResultScores) => Promise<string | null>;
};

const TARGET_WIDTH = 844;
const TARGET_HEIGHT = 390;

type ViewportLayout = {
  mode: "fill" | "desktop-frame" | "scaled-frame" | "rotated-portrait";
  scaleFactor: number;
};

function computeViewportLayout(isFullscreen: boolean): ViewportLayout {
  if (typeof window === "undefined") {
    return { mode: "desktop-frame", scaleFactor: 1 };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const isCoarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const isLandscape = width >= height;

  if (isFullscreen) {
    return { mode: "fill", scaleFactor: 1 };
  }

  if (isCoarse && !isLandscape) {
    return { mode: "rotated-portrait", scaleFactor: 1 };
  }

  if (isLandscape && (width <= 960 || height <= 500)) {
    return { mode: "fill", scaleFactor: 1 };
  }

  if (width >= TARGET_WIDTH + 16 && height >= TARGET_HEIGHT + 16) {
    return { mode: "desktop-frame", scaleFactor: 1 };
  }

  const scaleFactor = Math.min(
    (width - 16) / TARGET_WIDTH,
    (height - 16) / TARGET_HEIGHT,
    1,
  );
  return {
    mode: "scaled-frame",
    scaleFactor: Math.max(0.35, scaleFactor),
  };
}

type UndoToast = {
  goalId: string;
  label: string;
  isOwnGoal: boolean;
};

export function LiveMatchModal({
  game,
  isOpen,
  onClose,
  onFinishMatch,
}: LiveMatchModalProps) {
  const totalPlayers = game
    ? game.shirtsLineup.length + game.coletesLineup.length
    : 0;

  const [phase, setPhase] = useState<LiveMatchPhase>("pregame");
  const [gameMode, setGameMode] = useState<MatchFormat>("5x5");
  const [whistlesEnabled, setWhistlesEnabled] = useState<boolean>(
    () => totalPlayers > MATCH_FORMAT_CAPACITY["5x5"],
  );
  const [whistleFrequencyMinutes, setWhistleFrequencyMinutes] =
    useState<WhistleFrequencyMinutes>(2);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [goalEvents, setGoalEvents] = useState<GoalEvent[]>([]);
  const [mvpPlayerKey, setMvpPlayerKey] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vuvuzelaToastMinutes, setVuvuzelaToastMinutes] = useState<number | null>(
    null,
  );
  const [undoToast, setUndoToast] = useState<UndoToast | null>(null);
  const [pausedHintToast, setPausedHintToast] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewportLayout, setViewportLayout] = useState<ViewportLayout>(() =>
    computeViewportLayout(false),
  );

  const [soundEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem("boladas_sound_enabled");
      return saved !== null ? saved === "true" : true;
    } catch {
      return true;
    }
  });

  const overlayRef = useRef<HTMLDivElement>(null);
  const lastWhistleCheckpointRef = useRef<number>(-1);
  const undoTimerRef = useRef<number | null>(null);
  const pausedHintTimerRef = useRef<number | null>(null);
  const storageKey = game ? `boladas_live_match_${game.id}` : null;

  // Responsive layout tracking (strictly single horizontal mode)
  useEffect(() => {
    const update = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      setViewportLayout(computeViewportLayout(fsActive));
    };
    update();
    window.addEventListener("resize", update);
    document.addEventListener("fullscreenchange", update);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);

  // Allow Escape key to close modal on desktop without top-bar clutter
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, submitting]);

  // Restore saved live session or initialize pre-game defaults
  useEffect(() => {
    if (!game || !storageKey) return;

    const defaultMode: MatchFormat = "5x5";
    const defaultWhistles = totalPlayers > MATCH_FORMAT_CAPACITY[defaultMode];

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as PersistedLiveMatchState;
        const hasActiveMatch =
          parsed.phase === "live" ||
          parsed.phase === "postmatch" ||
          (parsed.elapsedSeconds ?? 0) > 0 ||
          (parsed.goalEvents?.length ?? 0) > 0;

        if (hasActiveMatch) {
          const restoredMode: MatchFormat =
            parsed.gameMode === "6x6" && totalPlayers >= 12 ? "6x6" : "5x5";
          const hasSurplus = totalPlayers > MATCH_FORMAT_CAPACITY[restoredMode];

          setPhase(parsed.phase === "postmatch" ? "postmatch" : "live");
          setGameMode(restoredMode);
          setWhistlesEnabled(
            hasSurplus
              ? typeof parsed.whistlesEnabled === "boolean"
                ? parsed.whistlesEnabled
                : true
              : false,
          );
          setWhistleFrequencyMinutes(
            parsed.whistleFrequencyMinutes === 1 ||
              parsed.whistleFrequencyMinutes === 2 ||
              parsed.whistleFrequencyMinutes === 3 ||
              parsed.whistleFrequencyMinutes === 5
              ? parsed.whistleFrequencyMinutes
              : 2,
          );
          setElapsedSeconds(parsed.elapsedSeconds ?? 0);
          setIsRunning(Boolean(parsed.isRunning) && parsed.phase !== "postmatch");
          setGoalEvents(Array.isArray(parsed.goalEvents) ? parsed.goalEvents : []);
          setMvpPlayerKey(parsed.mvpPlayerKey ?? null);
          setError(null);
          return;
        }
      }
    } catch {
      // Ignore storage read errors
    }

    setPhase("pregame");
    setGameMode(defaultMode);
    setWhistlesEnabled(defaultWhistles);
    setWhistleFrequencyMinutes(2);
    setElapsedSeconds(0);
    setIsRunning(false);
    setGoalEvents([]);
    setMvpPlayerKey(null);
    setError(null);
  }, [game, storageKey, totalPlayers]);

  // Persist active match state (only once match has started)
  useEffect(() => {
    if (!storageKey || phase === "pregame") return;
    try {
      const payload: PersistedLiveMatchState = {
        phase,
        gameMode,
        whistlesEnabled,
        whistleFrequencyMinutes,
        elapsedSeconds,
        isRunning,
        goalEvents,
        mvpPlayerKey,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [
    storageKey,
    phase,
    gameMode,
    whistlesEnabled,
    whistleFrequencyMinutes,
    elapsedSeconds,
    isRunning,
    goalEvents,
    mvpPlayerKey,
  ]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (pausedHintTimerRef.current !== null) {
        window.clearTimeout(pausedHintTimerRef.current);
      }
    };
  }, []);

  // Match clock tick
  useEffect(() => {
    if (phase !== "live" || !isRunning) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase, isRunning]);

  // Substitution whistle checkpoint
  useEffect(() => {
    if (phase !== "live" || !isRunning || !whistlesEnabled) return;
    const intervalSec = whistleFrequencyMinutes * 60;
    if (
      elapsedSeconds > 0 &&
      elapsedSeconds % intervalSec === 0 &&
      lastWhistleCheckpointRef.current !== elapsedSeconds
    ) {
      lastWhistleCheckpointRef.current = elapsedSeconds;
      if (soundEnabled) {
        playVuvuzela();
      }
      setVuvuzelaToastMinutes(Math.floor(elapsedSeconds / 60));
      const timer = window.setTimeout(() => setVuvuzelaToastMinutes(null), 3500);
      return () => window.clearTimeout(timer);
    }
  }, [
    phase,
    isRunning,
    whistlesEnabled,
    whistleFrequencyMinutes,
    elapsedSeconds,
    soundEnabled,
  ]);

  const { shirtsScore, coletesScore } = useMemo(
    () => computeScoresFromEvents(goalEvents),
    [goalEvents],
  );

  const playerStats = useMemo(() => {
    const goals: Record<string, number> = {};
    const ownGoals: Record<string, number> = {};
    for (const evt of goalEvents) {
      const target = evt.isOwnGoal ? ownGoals : goals;
      if (evt.playerId) {
        target[evt.playerId] = (target[evt.playerId] || 0) + 1;
      } else {
        const clean = stripOwnGoalSuffix(evt.playerName);
        if (clean) {
          target[clean] = (target[clean] || 0) + 1;
        }
      }
    }
    return { goals, ownGoals };
  }, [goalEvents]);

  const handleChangeGameMode = (mode: MatchFormat) => {
    if (mode === "6x6" && totalPlayers < 12) return;
    setGameMode(mode);
    setWhistlesEnabled(totalPlayers > MATCH_FORMAT_CAPACITY[mode]);
  };

  const handleStartFromPregame = async () => {
    if (soundEnabled) {
      playWhistleStart();
    }
    setPhase("live");
    setIsRunning(true);

    const isCoarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
    if (isCoarse) {
      try {
        if (!document.fullscreenElement && overlayRef.current?.requestFullscreen) {
          await overlayRef.current.requestFullscreen();
        }
      } catch {
        // Ignore unsupported fullscreen
      }
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (orientation: "landscape") => Promise<void>;
        };
        await orientation?.lock?.("landscape");
      } catch {
        // Ignore unsupported orientation lock
      }
    }
  };

  const toggleTimer = () => {
    setIsRunning((prev) => {
      const next = !prev;
      if (soundEnabled) {
        if (next) playWhistleStart();
        else playWhistlePause();
      }
      return next;
    });
  };

  const handleFinishLongPress = () => {
    if (soundEnabled) {
      playWhistleEnd();
    }
    setIsRunning(false);
    setUndoToast(null);
    setPhase("postmatch");
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        unlock?: () => void;
      };
      orientation?.unlock?.();
    } catch {
      // Ignore
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const showUndoToast = (goalId: string, label: string, isOwnGoal: boolean) => {
    setUndoToast({ goalId, label, isOwnGoal });
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 3000);
  };

  const showPausedTapHint = () => {
    setPausedHintToast(true);
    if (pausedHintTimerRef.current !== null) {
      window.clearTimeout(pausedHintTimerRef.current);
    }
    pausedHintTimerRef.current = window.setTimeout(() => {
      setPausedHintToast(false);
    }, 2200);
  };

  const addPlayerGoal = (
    creditedTeam: MatchTeam,
    player: GameLineupPlayer,
    isOwnGoal: boolean,
  ) => {
    if (!isRunning) return;

    const baseName = player.name?.trim() || "Jogador";
    const minute = Math.floor(elapsedSeconds / 60) + 1;
    const goalId = `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const newGoal: GoalEvent = {
      id: goalId,
      team: creditedTeam,
      elapsedSeconds,
      timeLabel: formatTimer(elapsedSeconds),
      minute,
      playerId: player.id,
      playerName: isOwnGoal ? `${baseName} (AG)` : baseName,
      isOwnGoal,
    };

    setGoalEvents((prev) => [...prev, newGoal]);
    showUndoToast(
      goalId,
      isOwnGoal ? `Autogolo ${baseName} (AG)` : `Golo ${baseName}`,
      isOwnGoal,
    );
  };

  const removeGoalById = (goalId: string) => {
    setGoalEvents((prev) => prev.filter((evt) => evt.id !== goalId));
    setUndoToast((current) => (current?.goalId === goalId ? null : current));
  };

  const handleSaveMatch = async () => {
    if (!game) return;
    const roster = buildRosterEntries(game.shirtsLineup, game.coletesLineup);
    const mvpEntry = mvpPlayerKey
      ? roster.find((entry) => entry.key === mvpPlayerKey) ?? null
      : null;

    setSubmitting(true);
    setError(null);
    const resultError = await onFinishMatch({
      shirtsScore,
      coletesScore,
      durationSeconds: elapsedSeconds,
      matchEvents: goalEvents,
      mvpPlayerId: mvpEntry?.player.id ?? null,
      mvpPlayerName: mvpEntry?.displayName ?? null,
      mvpPhotoUrl: null,
    });
    setSubmitting(false);

    if (resultError) {
      setError(resultError);
      return;
    }

    if (storageKey) {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    onClose();
  };

  if (!isOpen || !game) return null;

  const { dateLabel, timeLabel } = formatSchedule(game.scheduledAt);

  if (phase === "pregame") {
    return (
      <div
        ref={overlayRef}
        className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 select-none"
      >
        <PreGamePanel
          teamName={game.teamName}
          dateLabel={dateLabel}
          timeLabel={timeLabel}
          shirtsCount={game.shirtsLineup.length}
          coletesCount={game.coletesLineup.length}
          gameMode={gameMode}
          whistlesEnabled={whistlesEnabled}
          whistleFrequencyMinutes={whistleFrequencyMinutes}
          onChangeGameMode={handleChangeGameMode}
          onToggleWhistles={setWhistlesEnabled}
          onChangeWhistleFrequency={setWhistleFrequencyMinutes}
          onCancel={onClose}
          onStart={() => void handleStartFromPregame()}
        />
      </div>
    );
  }

  if (phase === "postmatch") {
    return (
      <div
        ref={overlayRef}
        className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4 select-none overflow-hidden"
      >
        <div
          data-testid="postmatch-portrait-shell"
          className="w-full max-w-[430px] h-full md:max-h-[860px] md:rounded-2xl bg-[var(--bg-app)] text-[var(--text-primary)] shadow-mui overflow-hidden flex flex-col"
        >
          <PostMatchScreen
            teamName={game.teamName}
            elapsedSeconds={elapsedSeconds}
            shirtsLineup={game.shirtsLineup}
            coletesLineup={game.coletesLineup}
            goalEvents={goalEvents}
            mvpPlayerKey={mvpPlayerKey}
            submitting={submitting}
            error={error}
            onChangeGoalEvents={setGoalEvents}
            onSelectMvp={setMvpPlayerKey}
            onBackToLive={() => setPhase("live")}
            onSaveMatch={() => void handleSaveMatch()}
          />
        </div>
      </div>
    );
  }

  const shellStyle: React.CSSProperties | undefined =
    viewportLayout.mode === "rotated-portrait"
      ? {
          width: "100dvh",
          height: "100vw",
          transform: "rotate(90deg)",
          transformOrigin: "center center",
        }
      : viewportLayout.mode === "scaled-frame"
        ? {
            width: `${TARGET_WIDTH}px`,
            height: `${TARGET_HEIGHT}px`,
            transform: `scale(${viewportLayout.scaleFactor})`,
            transformOrigin: "center center",
          }
        : undefined;

  const shellClassName =
    viewportLayout.mode === "fill"
      ? "w-full h-full flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] select-none overflow-hidden relative"
      : viewportLayout.mode === "desktop-frame"
        ? "w-[844px] h-[390px] flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] select-none overflow-hidden relative rounded-2xl shadow-mui"
        : "flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] select-none overflow-hidden relative rounded-2xl shadow-mui shrink-0";

  const renderTeamColumn = (team: MatchTeam) => {
    const isShirts = team === "shirts";
    const lineup = isShirts ? game.shirtsLineup : game.coletesLineup;
    const useTwoColumnGrid = lineup.length > 6;

    return (
      <section className="flex-1 flex flex-col min-h-0 overflow-hidden px-3">
        {/* Minimal Column Title */}
        <div
          className={`flex shrink-0 items-center pb-1.5 ${
            isShirts ? "justify-start" : "justify-end"
          }`}
        >
          <span className="ui-caption flex items-center gap-1.5">
            <span aria-hidden>{isShirts ? "👕" : "🦺"}</span>
            <span>{isShirts ? "Camisolas" : "Coletes"}</span>
          </span>
        </div>

        {/* Clean Borderless Player List */}
        <div
          className={`flex-1 overflow-y-auto scrollbar-hide ${
            useTwoColumnGrid
              ? "grid grid-cols-2 gap-1.5 content-start"
              : "flex flex-col gap-1.5"
          }`}
        >
          {lineup.length === 0 ? (
            <p className="col-span-2 text-center text-xs text-[var(--text-secondary)] py-4 italic">
              Sem jogadores
            </p>
          ) : (
            lineup.map((player, index) => {
              const key = getPlayerKey(player, team, index);
              const lookupKey = player.id ?? player.name?.trim() ?? "";
              const goalCount = lookupKey ? (playerStats.goals[lookupKey] ?? 0) : 0;
              const ownGoalCount = lookupKey
                ? (playerStats.ownGoals[lookupKey] ?? 0)
                : 0;
              const opposingTeam: MatchTeam = isShirts ? "coletes" : "shirts";

              return (
                <PlayerActionRow
                  key={key}
                  player={player}
                  team={team}
                  goalCount={goalCount}
                  ownGoalCount={ownGoalCount}
                  isRunning={isRunning}
                  compact={useTwoColumnGrid}
                  scaleFactor={viewportLayout.scaleFactor}
                  isRotated90={viewportLayout.mode === "rotated-portrait"}
                  onGoal={() => addPlayerGoal(team, player, false)}
                  onOwnGoal={() => addPlayerGoal(opposingTeam, player, true)}
                  onPausedTap={showPausedTapHint}
                />
              );
            })
          )}
        </div>
      </section>
    );
  };

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 backdrop-blur-sm select-none overflow-hidden"
    >
      <div
        data-testid="live-horizontal-shell"
        style={shellStyle}
        className={shellClassName}
      >
        <>
            {/* Ephemeral Floating Toasts */}
            {vuvuzelaToastMinutes !== null && (
              <div
                role="status"
                className="absolute bottom-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 shadow-mui animate-bounce"
              >
                <span>Troca · {vuvuzelaToastMinutes} min</span>
              </div>
            )}

            {undoToast && (
              <div
                role="status"
                data-testid="goal-undo-toast"
                className="absolute bottom-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[var(--bg-surface)] border border-[var(--border-color)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-mui"
              >
                <span>{undoToast.isOwnGoal ? "⚠️" : "⚽"}</span>
                <span>{undoToast.label}</span>
                <button
                  type="button"
                  onClick={() => removeGoalById(undoToast.goalId)}
                  className="rounded-full bg-primary-500/15 px-2 py-0.5 text-[10px] font-bold text-primary-600 dark:text-primary-300"
                >
                  Desfazer
                </button>
              </div>
            )}

            {pausedHintToast && !undoToast && (
              <div
                role="status"
                className="absolute bottom-14 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[var(--bg-surface)] border border-[var(--border-color)] px-3 py-1 text-[10px] font-semibold text-[var(--text-secondary)] shadow-mui"
              >
                Em pausa — toca no apito para retomar
              </div>
            )}

            {/* 1. Ultra-Clean Centered Scoreboard + Smaller Timer Below */}
            <header className="flex shrink-0 flex-col items-center justify-center pt-2.5 pb-1.5 px-4">
              <div
                data-testid="live-scoreboard"
                className="flex items-center gap-3 font-mono text-2xl font-bold tabular-nums leading-none"
              >
                <span className="flex items-center gap-1.5">
                  <span className="text-lg" aria-hidden>
                    👕
                  </span>
                  <span data-testid="score-shirts">{shirtsScore}</span>
                </span>
                <span className="text-sm font-semibold text-[var(--text-secondary)]">
                  –
                </span>
                <span className="flex items-center gap-1.5">
                  <span data-testid="score-coletes">{coletesScore}</span>
                  <span className="text-lg" aria-hidden>
                    🦺
                  </span>
                </span>
              </div>

              <div className="mt-1 flex items-center gap-2">
                <span
                  data-testid="live-timer"
                  className="font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]"
                >
                  {formatTimer(elapsedSeconds)}
                </span>
                {!isRunning && (
                  <span
                    data-testid="live-paused-pill"
                    className="rounded-full bg-amber-500/15 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300"
                  >
                    Pausa
                  </span>
                )}
              </div>
            </header>

            {/* 2. Center Arena: 2 Open Columns with Single Clean Hairline Divider */}
            <main className="flex-1 flex flex-row items-stretch divide-x divide-[var(--border-color)]/60 px-2 py-1 min-h-0 overflow-hidden">
              {renderTeamColumn("shirts")}
              {renderTeamColumn("coletes")}
            </main>

            {/* 3. Bottom Bar: Clean Timeline + Circular Referee Whistle Icon */}
            <footer className="flex h-14 shrink-0 items-center gap-4 px-4 pb-2 pt-1">
              <MatchTimeline
                goalEvents={goalEvents}
                elapsedSeconds={elapsedSeconds}
                whistlesEnabled={whistlesEnabled}
                whistleFrequencyMinutes={whistleFrequencyMinutes}
                onRemoveGoal={removeGoalById}
              />
              <WhistleButton
                isRunning={isRunning}
                onTogglePause={toggleTimer}
                onFinishLongPress={handleFinishLongPress}
              />
            </footer>
          </>
      </div>
    </div>
  );
}
