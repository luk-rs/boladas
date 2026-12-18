import { useRef, useState } from "react";
import type { GameLineupPlayer } from "../../types";
import { getInitials, type MatchTeam } from "./types";

const TAP_MAX_DISTANCE = 12;
const SLIDE_THRESHOLD = 50;
const MAX_VISUAL_SLIDE = 80;

export type PlayerActionRowProps = {
  player: GameLineupPlayer;
  team: MatchTeam;
  goalCount: number;
  ownGoalCount: number;
  isRunning: boolean;
  compact?: boolean;
  scaleFactor?: number;
  isRotated90?: boolean;
  onGoal: () => void;
  onOwnGoal: () => void;
  onPausedTap?: () => void;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  wasPaused: boolean;
};

export function PlayerActionRow({
  player,
  team,
  goalCount,
  ownGoalCount,
  isRunning,
  compact = false,
  scaleFactor = 1,
  isRotated90 = false,
  onGoal,
  onOwnGoal,
  onPausedTap,
}: PlayerActionRowProps) {
  const [dragOffset, setDragOffset] = useState(0);
  const dragRef = useRef<DragState | null>(null);

  const isShirts = team === "shirts";
  const displayName = player.name?.trim() || "Jogador";
  const inwardProgress = Math.abs(dragOffset);
  const isSliding = inwardProgress > 4;
  const thresholdMet = inwardProgress >= SLIDE_THRESHOLD;

  const computeDelta = (clientX: number, clientY: number, start: DragState) => {
    const safeScale = scaleFactor > 0 ? scaleFactor : 1;
    if (isRotated90) {
      return {
        dx: (clientY - start.startY) / safeScale,
        dy: -(clientX - start.startX) / safeScale,
      };
    }
    return {
      dx: (clientX - start.startX) / safeScale,
      dy: (clientY - start.startY) / safeScale,
    };
  };

  const resetDrag = () => {
    dragRef.current = null;
    setDragOffset(0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      wasPaused: !isRunning,
    };

    if (isRunning) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId || state.wasPaused) return;

    const { dx, dy } = computeDelta(e.clientX, e.clientY, state);
    if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      resetDrag();
      return;
    }

    const inwardDx = isShirts ? dx : -dx;
    if (inwardDx <= 0) {
      setDragOffset(0);
      return;
    }
    const clamped = Math.min(MAX_VISUAL_SLIDE, inwardDx);
    setDragOffset(isShirts ? clamped : -clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const { dx, dy } = computeDelta(e.clientX, e.clientY, state);
    resetDrag();

    if (state.wasPaused) {
      if (Math.abs(dx) < TAP_MAX_DISTANCE && Math.abs(dy) < TAP_MAX_DISTANCE) {
        onPausedTap?.();
      }
      return;
    }

    const inwardDx = isShirts ? dx : -dx;
    if (inwardDx >= SLIDE_THRESHOLD) {
      onOwnGoal();
      return;
    }

    if (Math.abs(dx) < TAP_MAX_DISTANCE && Math.abs(dy) < TAP_MAX_DISTANCE) {
      onGoal();
    }
  };

  return (
    <div
      data-testid={`player-row-${team}-${player.id ?? displayName}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={resetDrag}
      style={{ touchAction: "pan-y" }}
      className={`relative overflow-hidden rounded-xl select-none ${
        compact ? "h-[30px]" : "h-[36px]"
      } ${
        isSliding
          ? thresholdMet
            ? "bg-rose-600"
            : "bg-rose-500/20"
          : ""
      }`}
    >
      {/* Underlying Own-Goal (AG) reveal track shown during inward slide */}
      {isSliding && (
        <div
          className={`absolute inset-0 flex items-center px-3 text-[10px] font-bold uppercase tracking-wider ${
            isShirts ? "justify-start" : "justify-end"
          } ${thresholdMet ? "text-white" : "text-rose-600 dark:text-rose-300"}`}
          aria-hidden
        >
          <span>{isShirts ? "AG →" : "← AG"}</span>
        </div>
      )}

      {/* Clean foreground pill */}
      <div
        style={{ transform: `translateX(${dragOffset}px)` }}
        className={`relative z-10 flex h-full w-full items-center justify-between gap-2 rounded-xl px-2.5 shadow-sm ${
          dragOffset === 0 ? "transition-transform duration-150" : "transition-none"
        } ${
          !isRunning
            ? "bg-[var(--bg-surface)] opacity-60 text-[var(--text-secondary)] cursor-not-allowed"
            : "bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer active:scale-[0.99]"
        } ${isShirts ? "flex-row" : "flex-row-reverse"}`}
      >
        <div
          className={`flex items-center gap-2 min-w-0 ${
            isShirts ? "flex-row" : "flex-row-reverse"
          }`}
        >
          <span
            className={`flex shrink-0 items-center justify-center rounded-full font-bold ${
              compact ? "h-5 w-5 text-[9px]" : "h-6 w-6 text-[10px]"
            } ${
              isShirts
                ? "bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-200"
                : "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
            }`}
          >
            {getInitials(displayName)}
          </span>
          <span
            className={`truncate font-medium ${
              compact ? "text-[11px]" : "text-xs"
            }`}
          >
            {displayName}
          </span>
        </div>

        {(ownGoalCount > 0 || goalCount > 0) && (
          <div className="flex items-center gap-1 shrink-0">
            {ownGoalCount > 0 && (
              <span className="rounded-full bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200 px-1.5 py-0.5 text-[9px] font-bold">
                AG {ownGoalCount}
              </span>
            )}
            {goalCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  isShirts
                    ? "bg-primary-600 text-white"
                    : "bg-amber-500 text-slate-950"
                }`}
              >
                ⚽ {goalCount}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
