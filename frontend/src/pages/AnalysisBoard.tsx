import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Chess, DEFAULT_FEN, validateFen } from "../chess";
import { api } from "../api/client";
import type { components } from "../api/schema";
import {
  Chessboard,
  type BoardArrow,
  type BoardTheme,
  type MovePayload,
} from "../components/Chessboard/Chessboard";
import { EvalBar, EvalSparkline } from "../components/EvalBar";
import { MoveHistory } from "../components/MoveHistory";
import {
  BarChart3,
  Check,
  Copy,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
} from "../components/UI/Icons";
import { formatEvalLabel } from "../utils/eval";
import { soundEffects } from "../utils/sound";
import { useBoardPreferences } from "../hooks/useBoardPreferences";
import { usePreferences, usePreferencesStore } from "../stores/preferences";
import { useBoardHotkeys } from "../hooks/useBoardHotkeys";
import { ShortcutsHelp } from "../components/ShortcutsHelp";
import { CapturedPieces } from "../components/CapturedPieces";
import { parseMoveParam } from "../utils/gameExport";

type EngineCandidateLine = components["schemas"]["EngineCandidateLine"];
type AnalyzePgnResponse = components["schemas"]["AnalyzePgnResponse"];

interface TimelineFrame {
  fen: string;
  lastMove: { from: string; to: string } | null;
}

const CLASSIFICATION_BADGES: Record<string, string> = {
  best: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  good: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  inaccuracy: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  mistake: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  blunder: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export function AnalysisBoard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialParamFen = searchParams.get("fen");
  const startFen =
    initialParamFen && validateFen(initialParamFen).valid ? initialParamFen : DEFAULT_FEN;

  const [rootFen, setRootFen] = useState<string>(startFen);
  const [moves, setMoves] = useState<string[]>(() =>
    parseMoveParam(startFen, searchParams.get("moves"))
  );
  const [viewPly, setViewPly] = useState<number>(() => moves.length);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const { boardProps, lastMoveHighlight } = useBoardPreferences();
  const showMaterial = usePreferences().showMaterial;
  const boardTheme = boardProps.theme;
  const setBoardTheme = (theme: BoardTheme) => {
    usePreferencesStore.getState().setPreference("boardTheme", theme);
  };

  const [evalLines, setEvalLines] = useState<EngineCandidateLine[]>([]);
  const [topCp, setTopCp] = useState<number | null>(0);
  const [topMate, setTopMate] = useState<number | null>(null);
  const [bestMoveSan, setBestMoveSan] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [autoEval, setAutoEval] = useState<boolean>(true);
  const [showBestArrow, setShowBestArrow] = useState<boolean>(true);

  const [fenInput, setFenInput] = useState<string>(startFen);
  const [pgnInput, setPgnInput] = useState<string>("");
  const [pgnReport, setPgnReport] = useState<AnalyzePgnResponse | null>(null);
  const [analyzingPgn, setAnalyzingPgn] = useState<boolean>(false);
  const [importTab, setImportTab] = useState<"pgn" | "fen">("pgn");
  const [error, setError] = useState<string | null>(null);
  const [copiedFen, setCopiedFen] = useState<boolean>(false);

  const timeline = useMemo<TimelineFrame[]>(() => {
    const g = new Chess(rootFen);
    const frames: TimelineFrame[] = [{ fen: g.fen(), lastMove: null }];
    for (const san of moves) {
      try {
        const mv = g.move(san);
        frames.push({ fen: g.fen(), lastMove: { from: mv.from, to: mv.to } });
      } catch {
        break;
      }
    }
    return frames;
  }, [rootFen, moves]);

  const activeFrame = timeline[viewPly] ?? timeline[0] ?? { fen: DEFAULT_FEN, lastMove: null };

  const evaluatePosition = async (fenToEval: string) => {
    setEvaluating(true);
    try {
      const res = await api.POST("/api/analysis/evaluate", {
        body: { fen: fenToEval, multipv: 3 },
      });
      if (res.data) {
        setTopCp(res.data.centipawns ?? null);
        setTopMate(res.data.mate ?? null);
        setBestMoveSan(res.data.best_move ?? null);
        setEvalLines(res.data.lines);
      }
    } catch {
      // Keep previous evaluation state on transient offline failure
    } finally {
      setEvaluating(false);
    }
  };

  useEffect(() => {
    if (!autoEval) return;
    const timer = window.setTimeout(() => {
      void evaluatePosition(activeFrame.fen);
    }, 120);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activeFrame.fen, autoEval]);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useBoardHotkeys({
    onPrevious: () => {
      setViewPly((p) => Math.max(0, p - 1));
    },
    onNext: () => {
      setViewPly((p) => Math.min(timeline.length - 1, p + 1));
    },
    onFirst: () => {
      setViewPly(0);
    },
    onLast: () => {
      setViewPly(timeline.length - 1);
    },
    onFlip: () => {
      setOrientation((o) => (o === "white" ? "black" : "white"));
    },
    onHelp: () => {
      setShortcutsOpen((open) => !open);
    },
  });

  const bestMoveArrow = useMemo<BoardArrow | null>(() => {
    if (!showBestArrow || !bestMoveSan) return null;
    try {
      const g = new Chess(activeFrame.fen);
      const mv = g.move(bestMoveSan);
      return { from: mv.from, to: mv.to, color: "rgba(16, 185, 129, 0.88)" };
    } catch {
      return null;
    }
  }, [showBestArrow, bestMoveSan, activeFrame.fen]);

  const handlePlayMove = (mvPayload: MovePayload) => {
    setError(null);
    const g = new Chess(activeFrame.fen);
    try {
      const input: { from: string; to: string; promotion?: string } = {
        from: mvPayload.from,
        to: mvPayload.to,
      };
      if (mvPayload.promotion) input.promotion = mvPayload.promotion;
      const mv = g.move(input);
      // Branch cleanly from viewPly when analyzing earlier moves
      const truncated = moves.slice(0, viewPly);
      const nextMoves = [...truncated, mv.san];
      setMoves(nextMoves);
      setViewPly(nextMoves.length);
      setPgnReport(null);
      setFenInput(g.fen());
      soundEffects.playMove();
    } catch {
      setError("Illegal move attempted.");
    }
  };

  const handleApplyCandidateSan = (san: string) => {
    setError(null);
    const g = new Chess(activeFrame.fen);
    try {
      const mv = g.move(san);
      const truncated = moves.slice(0, viewPly);
      const nextMoves = [...truncated, mv.san];
      setMoves(nextMoves);
      setViewPly(nextMoves.length);
      setPgnReport(null);
      setFenInput(g.fen());
      soundEffects.playMove();
    } catch {
      setError(`Could not apply move ${san}`);
    }
  };

  const handleLoadCustomFen = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    const clean = fenInput.trim();
    const check = validateFen(clean);
    if (!check.valid) {
      setError(check.error ?? "Invalid FEN position.");
      return;
    }
    setRootFen(clean);
    setMoves([]);
    setViewPly(0);
    setPgnReport(null);
  };

  const handleAnalyzePgn = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!pgnInput.trim()) return;
    setError(null);
    setAnalyzingPgn(true);
    try {
      const res = await api.POST("/api/analysis/pgn", {
        body: { pgn: pgnInput.trim() },
      });
      if (!res.data) {
        setError("Failed to parse or evaluate PGN. Check move notation.");
        return;
      }
      setPgnReport(res.data);
      setRootFen(res.data.initial_fen);
      setMoves(res.data.moves.map((m) => m.san));
      setViewPly(res.data.moves.length);
    } catch {
      setError("Error analyzing PGN text.");
    } finally {
      setAnalyzingPgn(false);
    }
  };

  const handleResetBoard = () => {
    setRootFen(DEFAULT_FEN);
    setFenInput(DEFAULT_FEN);
    setMoves([]);
    setViewPly(0);
    setPgnReport(null);
    setError(null);
  };

  const handleCopyFen = () => {
    void navigator.clipboard.writeText(activeFrame.fen);
    setCopiedFen(true);
    setTimeout(() => {
      setCopiedFen(false);
    }, 1500);
  };

  const currentPgnEval = viewPly > 0 && pgnReport ? (pgnReport.moves[viewPly - 1] ?? null) : null;
  const activeEvalCp = currentPgnEval ? (currentPgnEval.centipawns ?? null) : topCp;
  const activeEvalMate = currentPgnEval ? (currentPgnEval.mate ?? null) : topMate;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 analysis-board-page">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-2">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>MultiPV Sandbox &amp; PGN Evaluator</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">Analysis Board</h1>
          <p className="text-xs text-slate-400 mt-1">
            Explore variations freely, inspect top engine candidate lines, or paste any PGN for full move accuracy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigate(
                `/sparring?mode=freeform&fen=${encodeURIComponent(activeFrame.fen)}`
              );
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
          >
            <Swords className="w-3.5 h-3.5" />
            Spar Engine Here
          </button>
          <button
            type="button"
            onClick={handleResetBoard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Starting Board
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: EvalBar + Chessboard */}
        <div className="lg:col-span-7 flex flex-col items-center space-y-3">
          <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyFen}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-900 text-[11px] hover:text-amber-300 transition"
              >
                {copiedFen ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                Copy FEN
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrientation((o) => (o === "white" ? "black" : "white"));
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-900 text-[11px] hover:text-amber-300 transition"
              >
                <RotateCcw className="w-3 h-3" />
                Flip
              </button>
              <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBestArrow}
                  onChange={(e) => {
                    setShowBestArrow(e.target.checked);
                  }}
                  className="rounded border-slate-700 bg-slate-800 text-amber-500"
                />
                Best Arrow
              </label>
            </div>

            <select
              aria-label="Analysis board theme"
              value={boardTheme}
              onChange={(e) => {
                setBoardTheme(e.target.value as BoardTheme);
              }}
              className="bg-[#161b27] border border-white/[0.08] text-[11px] text-slate-300 rounded-lg px-2 py-1"
            >
              <option value="walnut">Walnut</option>
              <option value="tournament">Tournament</option>
              <option value="obsidian">Obsidian</option>
            </select>
          </div>

          <div className="w-full max-w-[560px] flex items-start justify-center gap-3">
            <EvalBar centipawns={activeEvalCp} mate={activeEvalMate} orientation={orientation} />
            <div className="flex-1 rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/25 shadow-xl">
              <Chessboard
                fen={activeFrame.fen}
                orientation={orientation}
                {...boardProps}
                lastMove={lastMoveHighlight(activeFrame.lastMove)}
                hintArrow={bestMoveArrow}
                onMove={handlePlayMove}
              />
              {showMaterial && (
                <div className="flex items-center justify-between mt-2 px-1">
                  <CapturedPieces fen={activeFrame.fen} side={orientation === "white" ? "black" : "white"} />
                  <CapturedPieces fen={activeFrame.fen} side={orientation} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: MultiPV Lines + History + PGN/FEN Import */}
        <aside className="lg:col-span-5 space-y-4">
          {/* Engine Lines */}
          <section className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Engine Evaluation</span>
                {evaluating && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1 text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEval}
                    onChange={(e) => {
                      setAutoEval(e.target.checked);
                    }}
                    className="rounded border-slate-700 bg-slate-800 text-amber-500"
                  />
                  Auto
                </label>
                {!autoEval && (
                  <button
                    type="button"
                    onClick={() => {
                      void evaluatePosition(activeFrame.fen);
                    }}
                    className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-bold"
                  >
                    Evaluate
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              {evalLines.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Play any move or load a position to inspect top engine lines.
                </p>
              ) : (
                evalLines.map((line) => (
                  <button
                    key={`${String(line.rank)}-${line.uci}`}
                    type="button"
                    onClick={() => {
                      handleApplyCandidateSan(line.move_san);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-amber-500/40 text-left text-xs transition"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-amber-400 shrink-0">
                        #{String(line.rank)} {line.move_san}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 truncate">
                        {line.pv_san.slice(1).join(" ")}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-slate-200 shrink-0">
                      {formatEvalLabel(line.centipawns ?? null, line.mate ?? null)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* PGN Report Accuracy Summary */}
          {pgnReport && (
            <section className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">
                  {pgnReport.white} vs {pgnReport.black} ({pgnReport.result})
                </span>
                <span className="font-mono text-amber-400">
                  W {String(pgnReport.accuracy_white)}% • B {String(pgnReport.accuracy_black)}%
                </span>
              </div>

              <EvalSparkline
                points={pgnReport.moves.map((m) => ({
                  ply: m.ply,
                  san: m.san,
                  centipawns: m.centipawns ?? null,
                  mate: m.mate ?? null,
                  classification: m.classification,
                }))}
                selectedPly={viewPly}
                onSelectPly={(ply) => {
                  setViewPly(ply);
                }}
              />

              {currentPgnEval && (
                <div className="flex items-center justify-between text-xs px-2.5 py-2 rounded-lg bg-slate-900/90 border border-slate-800">
                  <span className="font-mono text-slate-200">
                    Ply {String(currentPgnEval.ply)}: {currentPgnEval.san}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                      CLASSIFICATION_BADGES[currentPgnEval.classification] ??
                      "bg-slate-800 text-slate-300 border-slate-700"
                    }`}
                  >
                    {currentPgnEval.classification}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Move History */}
          <div className="h-[220px]">
            <MoveHistory
              moves={moves}
              currentPly={viewPly}
              onSelectPly={(ply) => {
                setViewPly(ply);
              }}
              onFlipBoard={() => {
                setOrientation((o) => (o === "white" ? "black" : "white"));
              }}
              pgnText={moves.join(" ")}
            />
          </div>

          {/* Load FEN / Paste PGN */}
          <section className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
              <button
                type="button"
                onClick={() => {
                  setImportTab("pgn");
                }}
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition ${
                  importTab === "pgn"
                    ? "bg-amber-500/15 text-amber-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Import &amp; Analyze PGN
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportTab("fen");
                }}
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg transition ${
                  importTab === "fen"
                    ? "bg-amber-500/15 text-amber-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Load FEN
              </button>
            </div>

            {importTab === "pgn" ? (
              <form
                onSubmit={(e) => {
                  void handleAnalyzePgn(e);
                }}
                className="space-y-2"
              >
                <textarea
                  rows={3}
                  value={pgnInput}
                  onChange={(e) => {
                    setPgnInput(e.target.value);
                  }}
                  placeholder="Paste any game PGN (e.g. 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6)..."
                  aria-label="Paste PGN for analysis"
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={analyzingPgn || !pgnInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-40 transition"
                >
                  {analyzingPgn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{analyzingPgn ? "Analyzing Moves..." : "Analyze PGN"}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoadCustomFen} className="space-y-2">
                <input
                  type="text"
                  value={fenInput}
                  onChange={(e) => {
                    setFenInput(e.target.value);
                  }}
                  aria-label="Load custom FEN"
                  placeholder="Paste FEN position..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-200 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs transition"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                  Load Position
                </button>
              </form>
            )}
          </section>
        </aside>
      </div>
      <ShortcutsHelp
        isOpen={shortcutsOpen}
        onClose={() => {
          setShortcutsOpen(false);
        }}
        available={["onPrevious", "onNext", "onFirst", "onLast", "onFlip", "onHelp"]}
      />
    </div>
  );
}
