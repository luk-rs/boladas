export type GoalEvent = {
  id: string;
  team: "shirts" | "coletes";
  elapsedSeconds: number;
  timeLabel: string;
  minute: number;
  playerName?: string;
  playerId?: string;
  isOwnGoal?: boolean;
};

function isValidGoalEvent(entry: unknown): entry is GoalEvent {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    return false;
  }
  const candidate = entry as Partial<GoalEvent>;
  return candidate.team === "shirts" || candidate.team === "coletes";
}

/** Normalizes a JSON array or serialized JSON string of match goal events. */
export function parseMatchEvents(value: unknown): GoalEvent[] {
  let raw: unknown = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(isValidGoalEvent);
}

/** Formats match duration in seconds into a compact Portuguese label. */
export function formatDurationLabel(seconds: number | null | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return `${rounded}s`;
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs === 0 ? `${mins} min` : `${mins}m ${secs}s`;
}
