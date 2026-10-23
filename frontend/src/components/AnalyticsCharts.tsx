import { Clock, ShieldAlert, Sparkles, Trophy, Zap } from "./UI/Icons";
import { formatOpeningText } from "../utils/openings";

export interface OpeningStat {
  eco?: string | null | undefined;
  opening: string;
  color: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  win_rate: number;
}

export interface PhaseStat {
  phase: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  win_rate: number;
}

export interface EndgameSubtypeStat {
  subtype: string;
  games: number;
  wins: number;
  win_rate: number;
}

export interface TimeControlStat {
  category: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  win_rate: number;
  avg_moves: number;
}

export interface HabitsSummary {
  white_win_rate: number;
  black_win_rate: number;
  avg_castle_move?: number | null | undefined;
  castled_early_win_rate?: number | null | undefined;
  never_castled_loss_rate?: number | null | undefined;
  avg_game_moves: number;
  quick_losses: number;
}

interface AnalyticsChartsProps {
  estimatedElo?: number | undefined;
  winCount?: number | undefined;
  lossCount?: number | undefined;
  drawCount?: number | undefined;
  openingBreakdown?: OpeningStat[] | undefined;
  phaseStats?: PhaseStat[] | undefined;
  endgameSubtypes?: EndgameSubtypeStat[] | undefined;
  tacticalMotifs?: Record<string, number> | undefined;
  timeControls?: TimeControlStat[] | undefined;
  habits?: HabitsSummary | null | undefined;
}

const MOTIF_LABELS: Record<string, { label: string; isRisk: boolean }> = {
  hanging_pieces_missed: { label: "Hanging Pieces Missed", isRisk: true },
  hanging_piece_missed: { label: "Hanging Pieces Missed", isRisk: true },
  pins_against_king: { label: "King Pin Tension", isRisk: true },
  positions_with_pin: { label: "Pin Tension Positions", isRisk: false },
  knight_forks: { label: "Knight Fork Motifs", isRisk: false },
  knight_fork_opportunities: { label: "Knight Fork Motifs", isRisk: false },
  skewers: { label: "Skewer Motifs", isRisk: false },
  skewer_opportunities: { label: "Skewer Motifs", isRisk: false },
  discovered_checks: { label: "Discovered Checks", isRisk: false },
  time_trouble_games: { label: "Time Trouble (<30s)", isRisk: true },
};

export function AnalyticsCharts({
  estimatedElo,
  winCount = 0,
  lossCount = 0,
  drawCount = 0,
  openingBreakdown = [],
  phaseStats = [],
  endgameSubtypes = [],
  tacticalMotifs = {},
  timeControls = [],
  habits = null,
}: AnalyticsChartsProps) {
  const totalWdl = winCount + lossCount + drawCount;
  const motifEntries = Object.entries(tacticalMotifs).filter(
    ([key]) => key in MOTIF_LABELS
  );
  const hasAnyAnalytics =
    totalWdl > 0 ||
    openingBreakdown.length > 0 ||
    phaseStats.length > 0 ||
    timeControls.length > 0 ||
    motifEntries.length > 0;

  if (!hasAnyAnalytics) {
    return null;
  }

  const winPct = totalWdl > 0 ? Math.round((winCount / totalWdl) * 100) : 0;
  const drawPct = totalWdl > 0 ? Math.round((drawCount / totalWdl) * 100) : 0;
  const lossPct = totalWdl > 0 ? Math.max(0, 100 - winPct - drawPct) : 0;

  return (
    <div className="space-y-6 analytics-charts" data-testid="analytics-charts">
      {/* Performance Summary Strip */}
      {(totalWdl > 0 || estimatedElo !== undefined) && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Performance Breakdown</span>
            </div>
            {estimatedElo !== undefined && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold">
                <Trophy className="w-3.5 h-3.5" />
                Calibrated Rating: {String(estimatedElo)}
              </span>
            )}
          </div>

          {totalWdl > 0 && (
            <>
              <svg
                viewBox="0 0 100 6"
                className="w-full h-3 rounded-full overflow-hidden bg-slate-800"
                role="img"
                aria-label={`Win ${String(winPct)}%, Draw ${String(drawPct)}%, Loss ${String(lossPct)}%`}
              >
                <rect x="0" y="0" width={winPct} height="6" fill="#10b981" />
                <rect x={winPct} y="0" width={drawPct} height="6" fill="#64748b" />
                <rect x={winPct + drawPct} y="0" width={lossPct} height="6" fill="#f43f5e" />
              </svg>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
                <span className="text-emerald-400">
                  Wins: {String(winCount)} ({String(winPct)}%)
                </span>
                <span className="text-slate-400">
                  Draws: {String(drawCount)} ({String(drawPct)}%)
                </span>
                <span className="text-rose-400">
                  Losses: {String(lossCount)} ({String(lossPct)}%)
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Openings & Phase Mastery Grid */}
      {(openingBreakdown.length > 0 || phaseStats.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top Openings Stacked Bar Chart */}
          {openingBreakdown.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Opening Repertoire Results
                </h3>
                <span className="text-[11px] text-slate-400">
                  Top {String(Math.min(6, openingBreakdown.length))} lines
                </span>
              </div>
              <div className="space-y-3">
                {openingBreakdown.slice(0, 6).map((op) => {
                  const total = Math.max(1, op.games);
                  const wW = (op.wins / total) * 100;
                  const dW = (op.draws / total) * 100;
                  const lW = Math.max(0, 100 - wW - dW);
                  return (
                    <div key={`${op.opening}-${op.color}-${op.eco ?? ""}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-200 font-medium truncate">
                          {op.eco ? (
                            <span className="font-mono text-amber-400 mr-1.5">{op.eco}</span>
                          ) : null}
                          {formatOpeningText(op.opening)}
                          <span className="ml-1.5 text-[10px] uppercase text-slate-400">
                            ({op.color})
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-300 shrink-0">
                          {String(op.wins)}-{String(op.draws)}-{String(op.losses)} ({String(op.win_rate)}%)
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 4"
                        className="w-full h-2 rounded-full bg-slate-800 overflow-hidden"
                      >
                        <rect x="0" y="0" width={wW} height="4" fill="#10b981" />
                        <rect x={wW} y="0" width={dW} height="4" fill="#64748b" />
                        <rect x={wW + dW} y="0" width={lW} height="4" fill="#f43f5e" />
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Game Phase & Endgame Subtypes */}
          {phaseStats.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Game Phase Conversion
              </h3>
              <div className="space-y-3">
                {phaseStats.map((ph) => {
                  const pct = Math.min(100, Math.max(0, ph.win_rate));
                  const barFill =
                    pct >= 55 ? "#10b981" : pct >= 40 ? "#f59e0b" : "#f43f5e";
                  return (
                    <div key={ph.phase} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold capitalize text-slate-200">
                          {ph.phase}{" "}
                          <span className="text-slate-400 font-normal">
                            ({String(ph.games)} games)
                          </span>
                        </span>
                        <span className="font-mono text-slate-300">
                          {String(ph.win_rate)}% win
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 4"
                        className="w-full h-2 rounded-full bg-slate-800 overflow-hidden"
                      >
                        <rect x="0" y="0" width={pct} height="4" fill={barFill} />
                      </svg>
                    </div>
                  );
                })}
              </div>

              {endgameSubtypes.length > 0 && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Endgame Specialties
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {endgameSubtypes.map((sub) => (
                      <span
                        key={sub.subtype}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-200 font-mono"
                      >
                        <span className="capitalize font-sans text-slate-300">
                          {sub.subtype}
                        </span>
                        <span className="text-amber-400">
                          {String(sub.win_rate)}% ({String(sub.games)})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Time Controls & Habit Metrics */}
      {(timeControls.length > 0 || habits !== null) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {timeControls.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                <Clock className="w-4 h-4 text-amber-400" />
                <span>Time Control Conversion</span>
              </div>
              <div className="space-y-2.5">
                {timeControls.map((tc) => (
                  <div key={tc.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        {tc.category}{" "}
                        <span className="text-slate-400 font-normal">
                          ({String(tc.games)} games • avg {String(tc.avg_moves)}m)
                        </span>
                      </span>
                      <span className="font-mono text-slate-300">{String(tc.win_rate)}%</span>
                    </div>
                    <svg viewBox="0 0 100 4" className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <rect
                        x="0"
                        y="0"
                        width={Math.min(100, Math.max(0, tc.win_rate))}
                        height="4"
                        fill={tc.win_rate >= 55 ? "#10b981" : tc.win_rate >= 45 ? "#f59e0b" : "#f43f5e"}
                      />
                    </svg>
                  </div>
                ))}
              </div>
            </div>
          )}

          {habits !== null && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Color &amp; Development Habits</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                  <div className="text-base font-extrabold font-mono text-slate-100">
                    {String(habits.white_win_rate)}%
                  </div>
                  <div className="text-[11px] text-slate-400">White Win %</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                  <div className="text-base font-extrabold font-mono text-slate-100">
                    {String(habits.black_win_rate)}%
                  </div>
                  <div className="text-[11px] text-slate-400">Black Win %</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                  <div className="text-base font-extrabold font-mono text-amber-300">
                    {habits.avg_castle_move !== null && habits.avg_castle_move !== undefined
                      ? `Move ${String(habits.avg_castle_move)}`
                      : "—"}
                  </div>
                  <div className="text-[11px] text-slate-400">Avg Castle</div>
                </div>
                {habits.castled_early_win_rate !== null &&
                  habits.castled_early_win_rate !== undefined && (
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                      <div className="text-base font-extrabold font-mono text-emerald-300">
                        {String(habits.castled_early_win_rate)}%
                      </div>
                      <div className="text-[11px] text-slate-400">Castled &le;10m Win</div>
                    </div>
                  )}
                {habits.never_castled_loss_rate !== null &&
                  habits.never_castled_loss_rate !== undefined && (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3">
                      <div className="text-base font-extrabold font-mono text-rose-300">
                        {String(habits.never_castled_loss_rate)}%
                      </div>
                      <div className="text-[11px] text-slate-400">Uncastled Loss</div>
                    </div>
                  )}
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
                  <div className="text-base font-extrabold font-mono text-slate-100">
                    {String(habits.quick_losses)}
                  </div>
                  <div className="text-[11px] text-slate-400">Quick Losses (&le;20m)</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tactical Motifs Radar Strip */}
      {motifEntries.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Tactical Pattern Frequency</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {motifEntries.map(([key, value]) => {
              const meta = MOTIF_LABELS[key] ?? { label: key, isRisk: false };
              return (
                <div
                  key={key}
                  className={`rounded-xl border p-3 text-center space-y-1 ${
                    meta.isRisk && value > 0
                      ? "border-rose-500/30 bg-rose-500/10"
                      : "border-slate-800 bg-slate-900/90"
                  }`}
                >
                  <div
                    className={`text-xl font-extrabold font-mono ${
                      meta.isRisk && value > 0 ? "text-rose-400" : "text-slate-100"
                    }`}
                  >
                    {String(value)}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-tight">{meta.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
