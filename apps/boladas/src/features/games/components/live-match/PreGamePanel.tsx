import {
  MATCH_FORMAT_CAPACITY,
  WHISTLE_FREQUENCIES,
  type MatchFormat,
  type WhistleFrequencyMinutes,
} from "./types";

export type PreGamePanelProps = {
  teamName: string;
  dateLabel: string;
  timeLabel: string;
  shirtsCount: number;
  coletesCount: number;
  gameMode: MatchFormat;
  whistlesEnabled: boolean;
  whistleFrequencyMinutes: WhistleFrequencyMinutes;
  onChangeGameMode: (mode: MatchFormat) => void;
  onToggleWhistles: (enabled: boolean) => void;
  onChangeWhistleFrequency: (freq: WhistleFrequencyMinutes) => void;
  onCancel: () => void;
  onStart: () => void;
};

export function PreGamePanel({
  teamName,
  dateLabel,
  timeLabel,
  shirtsCount,
  coletesCount,
  gameMode,
  whistlesEnabled,
  whistleFrequencyMinutes,
  onChangeGameMode,
  onToggleWhistles,
  onChangeWhistleFrequency,
  onCancel,
  onStart,
}: PreGamePanelProps) {
  const totalPlayers = shirtsCount + coletesCount;
  const canSelect6x6 = totalPlayers >= 12;
  const effectiveMode: MatchFormat =
    gameMode === "6x6" && !canSelect6x6 ? "5x5" : gameMode;
  const capacity = MATCH_FORMAT_CAPACITY[effectiveMode];
  const substitutesCount = Math.max(0, totalPlayers - capacity);
  const hasSubstitutes = substitutesCount > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pregame-title"
      className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-mui p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="pregame-title" className="text-lg font-bold">
            {teamName}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {dateLabel} · {timeLabel} · 👕 {shirtsCount} vs 🦺 {coletesCount} ({totalPlayers} jogadores)
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-app)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          ✕
        </button>
      </div>

      {/* Format Selector: 5x5 vs 6x6 (6x6 requires >= 12 players) */}
      <div className="space-y-2">
        <p className="ui-caption">Formato do Jogo</p>
        <div className="grid grid-cols-2 gap-2.5">
          {(["5x5", "6x6"] as MatchFormat[]).map((mode) => {
            const active = effectiveMode === mode;
            const disabled = mode === "6x6" && !canSelect6x6;
            const cap = MATCH_FORMAT_CAPACITY[mode];
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                onClick={() => onChangeGameMode(mode)}
                aria-pressed={active}
                className={`flex flex-col items-center justify-center rounded-xl px-3 py-2.5 transition-all ${
                  disabled
                    ? "bg-[var(--bg-app)] text-[var(--text-secondary)] opacity-45 cursor-not-allowed"
                    : active
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 active:scale-[0.98]"
                      : "bg-[var(--bg-app)] text-[var(--text-primary)] active:scale-[0.98]"
                }`}
              >
                <span className="text-base font-bold">{mode}</span>
                <span
                  className={`text-[11px] ${
                    active ? "text-emerald-100" : "text-[var(--text-secondary)]"
                  }`}
                >
                  {disabled ? "Mín. 12 jogadores" : `${cap} em campo`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Substitution Whistles (Enabled only when surplus > 10 in 5x5 or > 12 in 6x6) */}
      <div className="rounded-xl bg-[var(--bg-app)] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className={hasSubstitutes ? "" : "opacity-60"}>
            <p className="text-sm font-semibold">Apitos de Substituição</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {hasSubstitutes
                ? `${substitutesCount} suplente${substitutesCount > 1 ? "s" : ""} disponível${substitutesCount > 1 ? "is" : ""}`
                : `Sem suplentes para ${effectiveMode}`}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            disabled={!hasSubstitutes}
            aria-checked={hasSubstitutes && whistlesEnabled}
            aria-label="Ativar apitos de substituição"
            onClick={() => {
              if (!hasSubstitutes) return;
              onToggleWhistles(!whistlesEnabled);
            }}
            style={{
              backgroundColor:
                hasSubstitutes && whistlesEnabled ? "#059669" : undefined,
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              !hasSubstitutes
                ? "bg-[var(--border-color)] opacity-50 cursor-not-allowed"
                : whistlesEnabled
                  ? "bg-emerald-600"
                  : "bg-slate-400 dark:bg-slate-600"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                hasSubstitutes && whistlesEnabled
                  ? "translate-x-6"
                  : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {hasSubstitutes && whistlesEnabled && (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {WHISTLE_FREQUENCIES.map((freq) => {
              const active = whistleFrequencyMinutes === freq;
              return (
                <button
                  key={freq}
                  type="button"
                  onClick={() => onChangeWhistleFrequency(freq)}
                  aria-pressed={active}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    active
                      ? "bg-primary-600 text-white shadow-sm"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {freq} min
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-app)] active:scale-[0.98]"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onStart}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500 active:scale-[0.98]"
        >
          <span aria-hidden>⚽</span>
          <span>Iniciar Jogo</span>
        </button>
      </div>
    </div>
  );
}
