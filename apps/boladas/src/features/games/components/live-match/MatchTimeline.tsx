import { useEffect, useRef, useState } from "react";
import type { GoalEvent } from "../../types";
import { getInitials, stripOwnGoalSuffix } from "./types";

export type MatchTimelineProps = {
  goalEvents: GoalEvent[];
  elapsedSeconds: number;
  whistlesEnabled: boolean;
  whistleFrequencyMinutes: number;
  onRemoveGoal: (goalId: string) => void;
};

export function MatchTimeline({
  goalEvents,
  elapsedSeconds,
  whistlesEnabled,
  whistleFrequencyMinutes,
  onRemoveGoal,
}: MatchTimelineProps) {
  const [armedMarkerId, setArmedMarkerId] = useState<string | null>(null);
  const armedRef = useRef<{ id: string; at: number } | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    };
  }, []);

  const lastEventSec = goalEvents.reduce(
    (max, evt) => Math.max(max, evt.elapsedSeconds),
    0,
  );
  const timelineSpanSeconds = Math.max(600, elapsedSeconds, lastEventSec + 30);

  const whistleTicks: number[] = [];
  if (whistlesEnabled && whistleFrequencyMinutes > 0) {
    const step = whistleFrequencyMinutes * 60;
    for (let sec = step; sec < timelineSpanSeconds; sec += step) {
      whistleTicks.push(sec);
    }
  }

  const handleMarkerClick = (evt: GoalEvent) => {
    const now = Date.now();
    const current = armedRef.current;

    if (current && current.id === evt.id && now - current.at <= 2200) {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
      armedRef.current = null;
      setArmedMarkerId(null);
      onRemoveGoal(evt.id);
      return;
    }

    armedRef.current = { id: evt.id, at: now };
    setArmedMarkerId(evt.id);
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
    }
    clearTimerRef.current = window.setTimeout(() => {
      armedRef.current = null;
      setArmedMarkerId(null);
    }, 2200);
  };

  const armedEvent = armedMarkerId
    ? goalEvents.find((evt) => evt.id === armedMarkerId) ?? null
    : null;

  const progressPct = Math.min(100, (elapsedSeconds / timelineSpanSeconds) * 100);

  // Prevent adjacent goal markers from overlapping when goals occur close in time
  const minGapPct = goalEvents.length > 14 ? 88 / goalEvents.length : 6.5;
  const markerPositions: number[] = [];
  for (let i = 0; i < goalEvents.length; i++) {
    const rawPct = Math.min(
      95,
      Math.max(4, (goalEvents[i].elapsedSeconds / timelineSpanSeconds) * 100),
    );
    const prevPct = i > 0 ? markerPositions[i - 1] : -Infinity;
    const placedPct = Math.max(rawPct, prevPct + minGapPct);
    markerPositions.push(Math.min(96, placedPct));
  }
  for (let i = markerPositions.length - 2; i >= 0; i--) {
    if (markerPositions[i] > markerPositions[i + 1] - minGapPct) {
      markerPositions[i] = Math.max(4, markerPositions[i + 1] - minGapPct);
    }
  }

  return (
    <div className="relative flex-1 flex flex-col justify-center min-w-0 h-full">
      {/* Hint pill shown after single tap on a marker */}
      {armedEvent && (
        <div
          role="status"
          data-testid="timeline-double-tap-hint"
          className="absolute -top-6 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap rounded-full bg-[var(--bg-surface)] border border-rose-400/60 px-2.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300 shadow-mui"
        >
          2x toque para anular:{" "}
          {stripOwnGoalSuffix(armedEvent.playerName) || "Golo"}{" "}
          {armedEvent.isOwnGoal ? "(AG)" : ""} · {armedEvent.minute}&apos;
        </div>
      )}

      {/* Clean Track */}
      <div className="relative h-8 flex items-center">
        <div className="relative w-full h-1 rounded-full bg-[var(--border-color)] overflow-visible">
          <div
            className="h-full rounded-full bg-emerald-500/70 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />

          {whistleTicks.map((sec) => {
            const pct = (sec / timelineSpanSeconds) * 100;
            return (
              <span
                key={`tick-${sec}`}
                style={{ left: `${pct}%` }}
                title={`Apito ${Math.round(sec / 60)}'`}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-px bg-[var(--text-secondary)]/35"
              />
            );
          })}
        </div>

        {goalEvents.map((evt, index) => {
          const clampedPct = markerPositions[index] ?? 4;
          const isArmed = armedMarkerId === evt.id;
          const isShirts = evt.team === "shirts";
          const cleanName = stripOwnGoalSuffix(evt.playerName);
          const initials = evt.isOwnGoal ? "AG" : getInitials(cleanName);

          return (
            <button
              key={evt.id}
              type="button"
              data-testid={`timeline-marker-${evt.id}`}
              onClick={() => handleMarkerClick(evt)}
              style={{ left: `${clampedPct}%` }}
              title={`${cleanName || (isShirts ? "Camisolas" : "Coletes")} · ${evt.minute}' (2x toque para anular)`}
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold shadow-sm transition-transform active:scale-90 ${
                isArmed
                  ? "scale-110 ring-2 ring-rose-500 bg-rose-600 text-white z-30"
                  : evt.isOwnGoal
                    ? "bg-rose-600 text-white"
                    : isShirts
                      ? "bg-primary-600 text-white"
                      : "bg-amber-500 text-slate-950"
              }`}
            >
              <span>{initials}</span>
              <span className="opacity-85">{evt.minute}&apos;</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
