import { computeWhiteFillPercent, formatEvalLabel } from "../utils/eval";

export interface EvalPoint {
  ply: number;
  san: string;
  centipawns: number | null;
  mate: number | null;
  classification: string;
}

interface EvalBarProps {
  centipawns: number | null;
  mate: number | null;
  orientation?: "white" | "black" | undefined;
}

export function EvalBar({ centipawns, mate, orientation = "white" }: EvalBarProps) {
  const whitePct = computeWhiteFillPercent(centipawns, mate);
  const label = formatEvalLabel(centipawns, mate);
  const isWhiteAdvantage = (mate !== null && mate > 0) || ((centipawns ?? 0) >= 0 && mate === null);

  return (
    <div
      className="flex flex-col items-center gap-1.5 select-none"
      data-testid="eval-bar"
      aria-label={`Engine evaluation ${label}`}
    >
      <div className="relative w-7 h-80 sm:h-96 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shadow-inner flex flex-col">
        {orientation === "white" ? (
          <>
            <div
              className="w-full bg-slate-800 transition-all duration-300"
              style={{ height: `${String(100 - whitePct)}%` }}
            />
            <div
              className="w-full bg-slate-100 transition-all duration-300"
              style={{ height: `${String(whitePct)}%` }}
            />
          </>
        ) : (
          <>
            <div
              className="w-full bg-slate-100 transition-all duration-300"
              style={{ height: `${String(whitePct)}%` }}
            />
            <div
              className="w-full bg-slate-800 transition-all duration-300"
              style={{ height: `${String(100 - whitePct)}%` }}
            />
          </>
        )}
        <span
          className={`absolute left-0 right-0 text-center text-[9px] font-mono font-bold px-0.5 ${
            isWhiteAdvantage
              ? "bottom-1.5 text-slate-900"
              : "top-1.5 text-slate-200"
          }`}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

interface EvalSparklineProps {
  points: EvalPoint[];
  selectedPly: number;
  onSelectPly: (ply: number) => void;
}

export function EvalSparkline({ points, selectedPly, onSelectPly }: EvalSparklineProps) {
  if (points.length === 0) return null;

  const width = 320;
  const height = 72;
  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1 ? width / 2 : (idx / (points.length - 1)) * (width - 12) + 6;
    const clampedCp =
      pt.mate !== null
        ? pt.mate > 0
          ? 700
          : -700
        : Math.max(-700, Math.min(700, pt.centipawns ?? 0));
    const y = height / 2 - (clampedCp / 700) * (height / 2 - 8);
    return { x, y, pt };
  });

  const polylineStr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>Evaluation Advantage Chart</span>
        <span className="font-mono">Ply {String(selectedPly)}/{String(points.length)}</span>
      </div>
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        className="w-full h-20 cursor-pointer"
        role="img"
        aria-label="Evaluation progression graph"
      >
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#334155"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <polyline
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2"
          strokeLinejoin="round"
          points={polylineStr}
        />
        {coords.map(({ x, y, pt }) => {
          const isSelected = pt.ply === selectedPly;
          const isBlunder = pt.classification === "blunder";
          const isMistake = pt.classification === "mistake";
          if (!isSelected && !isBlunder && !isMistake) return null;
          return (
            <circle
              key={pt.ply}
              cx={x}
              cy={y}
              r={isSelected ? 4.5 : 3}
              fill={isBlunder ? "#f43f5e" : isMistake ? "#fb923c" : "#fbbf24"}
              stroke="#0f172a"
              strokeWidth="1"
              onClick={() => {
                onSelectPly(pt.ply);
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}
