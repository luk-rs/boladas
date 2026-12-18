import { useEffect, useRef, useState } from "react";

const LONG_PRESS_DURATION_MS = 2000;
const RING_RADIUS = 22;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export type WhistleButtonProps = {
  isRunning: boolean;
  onTogglePause: () => void;
  onFinishLongPress: () => void;
};

function WhistleIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {/* Mouthpiece + barrel + pea chamber */}
      <path d="M3 10h8.5a5.5 5.5 0 1 1-4.8 8.2A5.5 5.5 0 0 1 6.5 13H3a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1Z" />
      <path d="M7.5 10v2.5" />
      <circle cx="11.5" cy="15.5" r="1.5" />
      {/* Lanyard ring */}
      <circle cx="18.5" cy="9.5" r="1.8" />
    </svg>
  );
}

export function WhistleButton({
  isRunning,
  onTogglePause,
  onFinishLongPress,
}: WhistleButtonProps) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);

  const pressStartRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const intervalRef = useRef<number | null>(null);

  const clearHold = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    pressStartRef.current = null;
    pointerIdRef.current = null;
    setIsHolding(false);
    setHoldProgress(0);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    longPressTriggeredRef.current = false;
    pointerIdRef.current = e.pointerId;
    pressStartRef.current = Date.now();
    setIsHolding(true);
    setHoldProgress(0);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
    }

    intervalRef.current = window.setInterval(() => {
      if (pressStartRef.current === null) return;
      const elapsed = Date.now() - pressStartRef.current;
      const progress = Math.min(1, elapsed / LONG_PRESS_DURATION_MS);
      setHoldProgress(progress);

      if (progress >= 1 && !longPressTriggeredRef.current) {
        longPressTriggeredRef.current = true;
        clearHold();
        onFinishLongPress();
      }
    }, 30);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const wasTriggered = longPressTriggeredRef.current;
    clearHold();
    if (!wasTriggered) {
      onTogglePause();
    }
  };

  const handlePointerCancel = () => {
    clearHold();
  };

  const dashOffset = RING_CIRCUMFERENCE * (1 - holdProgress);

  return (
    <button
      type="button"
      data-testid="whistle-button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: "none" }}
      aria-label={
        isRunning
          ? "Apito: 1 toque para pausar, segurar 2 segundos para terminar"
          : "Apito: 1 toque para retomar, segurar 2 segundos para terminar"
      }
      title={
        isRunning
          ? "Toque: Pausar · Segurar 2s: Terminar"
          : "Toque: Retomar · Segurar 2s: Terminar"
      }
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-mui select-none transition-transform active:scale-95 ${
        isHolding
          ? "bg-rose-600 text-white"
          : isRunning
            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-app)]"
            : "bg-emerald-600 text-white hover:bg-emerald-500"
      }`}
    >
      {/* Circular 2s long-press progress ring */}
      {isHolding && (
        <svg
          viewBox="0 0 48 48"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          aria-hidden
        >
          <circle
            cx="24"
            cy="24"
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="3"
          />
          <circle
            cx="24"
            cy="24"
            r={RING_RADIUS}
            fill="none"
            stroke="white"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </svg>
      )}

      <WhistleIcon className="h-6 w-6" />
    </button>
  );
}
