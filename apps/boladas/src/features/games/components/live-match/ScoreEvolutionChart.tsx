import { useMemo } from "react";
import type { GoalEvent } from "../../types";

export type ScoreEvolutionChartProps = {
  goalEvents: GoalEvent[];
  elapsedSeconds: number;
};

type ScorePoint = {
  sec: number;
  shirts: number;
  coletes: number;
  team?: "shirts" | "coletes";
};

function buildStepPath(
  points: ScorePoint[],
  getValue: (p: ScorePoint) => number,
  toX: (sec: number) => number,
  toY: (score: number) => number,
): string {
  if (points.length === 0) return "";
  let d = `M ${toX(points[0].sec).toFixed(1)} ${toY(getValue(points[0])).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prevY = toY(getValue(points[i - 1]));
    const nextX = toX(points[i].sec);
    const nextY = toY(getValue(points[i]));
    d += ` L ${nextX.toFixed(1)} ${prevY.toFixed(1)} L ${nextX.toFixed(1)} ${nextY.toFixed(1)}`;
  }
  return d;
}

export function ScoreEvolutionChart({
  goalEvents,
  elapsedSeconds,
}: ScoreEvolutionChartProps) {
  const { points, maxSec, maxScore } = useMemo(() => {
    const sorted = [...goalEvents].sort(
      (a, b) => a.elapsedSeconds - b.elapsedSeconds,
    );
    const lastGoalSec = sorted.reduce(
      (acc, evt) => Math.max(acc, evt.elapsedSeconds),
      0,
    );
    const span = Math.max(60, elapsedSeconds, lastGoalSec);

    let shirts = 0;
    let coletes = 0;
    const pts: ScorePoint[] = [{ sec: 0, shirts: 0, coletes: 0 }];

    for (const evt of sorted) {
      if (evt.team === "shirts") shirts += 1;
      else coletes += 1;
      pts.push({
        sec: evt.elapsedSeconds,
        shirts,
        coletes,
        team: evt.team,
      });
    }

    pts.push({ sec: span, shirts, coletes });

    return {
      points: pts,
      maxSec: span,
      maxScore: Math.max(1, shirts, coletes),
    };
  }, [goalEvents, elapsedSeconds]);

  const width = 340;
  const height = 104;
  const padLeft = 22;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 20;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toX = (sec: number) => padLeft + (sec / maxSec) * plotW;
  const toY = (score: number) => padTop + plotH - (score / maxScore) * plotH;

  const shirtsPath = buildStepPath(points, (p) => p.shirts, toX, toY);
  const coletesPath = buildStepPath(points, (p) => p.coletes, toX, toY);

  const yTicks = maxScore <= 4
    ? Array.from({ length: maxScore + 1 }, (_, i) => i)
    : [0, Math.ceil(maxScore / 2), maxScore];

  const endMin = Math.max(1, Math.ceil(maxSec / 60));
  const midMin = Math.round(endMin / 2);

  return (
    <div className="rounded-2xl bg-[var(--bg-surface)] p-3.5 shadow-sm space-y-2">
      <div className="flex items-center justify-between">
        <span className="ui-caption">Evolução do Resultado</span>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-[var(--text-secondary)]">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
            Camisolas
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
            Coletes
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-28 overflow-visible"
        role="img"
        aria-label="Gráfico da evolução do resultado"
      >
        {/* Horizontal score gridlines */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={`y-${tick}`}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.12}
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-[var(--text-secondary)] text-[9px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* X-axis minute labels */}
        <text
          x={padLeft}
          y={height - 4}
          textAnchor="start"
          className="fill-[var(--text-secondary)] text-[9px] font-mono"
        >
          0&apos;
        </text>
        {endMin > 2 && (
          <text
            x={padLeft + plotW / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-[var(--text-secondary)] text-[9px] font-mono"
          >
            {midMin}&apos;
          </text>
        )}
        <text
          x={width - padRight}
          y={height - 4}
          textAnchor="end"
          className="fill-[var(--text-secondary)] text-[9px] font-mono"
        >
          {endMin}&apos;
        </text>

        {/* Step lines */}
        <path
          d={shirtsPath}
          fill="none"
          stroke="#0284c7"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={coletesPath}
          fill="none"
          stroke="#f59e0b"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Goal dots */}
        {points.map((pt, idx) => {
          if (!pt.team) return null;
          const isShirts = pt.team === "shirts";
          return (
            <circle
              key={`pt-${idx}`}
              cx={toX(pt.sec)}
              cy={toY(isShirts ? pt.shirts : pt.coletes)}
              r={3.5}
              fill={isShirts ? "#0284c7" : "#f59e0b"}
              stroke="var(--bg-surface)"
              strokeWidth={1.5}
            />
          );
        })}
      </svg>
    </div>
  );
}
