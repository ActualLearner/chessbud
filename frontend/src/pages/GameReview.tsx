import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Chess, DEFAULT_FEN } from "../chess";
import { Chessboard, type BoardArrow } from "../components/Chessboard/Chessboard";
import { EvalBar, EvalSparkline } from "../components/EvalBar";
import { formatEvalLabel } from "../utils/eval";
import { MoveHistory } from "../components/MoveHistory";
import { Loader2, RotateCcw, ShieldAlert, Sparkles, Swords } from "../components/UI/Icons";
import { formatOpeningText } from "../utils/openings";
import { useBoardPreferences } from "../hooks/useBoardPreferences";
import { useBoardHotkeys } from "../hooks/useBoardHotkeys";
import { ShortcutsHelp } from "../components/ShortcutsHelp";
import { CapturedPieces } from "../components/CapturedPieces";
import { usePreferences } from "../stores/preferences";
import { GameExportMenu } from "../components/GameExportMenu";

const CLASSIFICATION_STYLES: Record<string, string> = {
  best: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  good: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  inaccuracy: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  mistake: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  blunder: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

interface TimelineFrame {
  fen: string;
  lastMove: { from: string; to: string } | null;
}

export function GameReview() {
  const { boardProps, lastMoveHighlight } = useBoardPreferences();
  const showMaterial = usePreferences().showMaterial;
  const { gameId } = useParams<{ gameId: string }>();
  const [viewPly, setViewPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<"white" | "black">("white");

  const {
    data: gameDetail,
    isLoading: loadingGame,
    error: gameError,
  } = useQuery({
    queryKey: ["game-detail", gameId],
    queryFn: async () => {
      if (!gameId) return null;
      const res = await api.GET("/api/profile/games/{game_id}", {
        params: { path: { game_id: gameId } },
      });
      return res.data ?? null;
    },
    enabled: Boolean(gameId),
  });

  const {
    data: analysis,
    isLoading: loadingAnalysis,
    refetch: runAnalysis,
  } = useQuery({
    queryKey: ["game-analysis", gameId],
    queryFn: async () => {
      if (!gameId) return null;
      const res = await api.GET("/api/profile/games/{game_id}/analysis", {
        params: { path: { game_id: gameId } },
      });
      return res.data ?? null;
    },
    enabled: Boolean(gameId),
  });

  useEffect(() => {
    if (gameDetail?.player_color === "black") {
      setOrientation("black");
    } else if (gameDetail?.player_color === "white") {
      setOrientation("white");
    }
  }, [gameDetail?.player_color]);

  const timeline = useMemo<TimelineFrame[]>(() => {
    const frames: TimelineFrame[] = [{ fen: DEFAULT_FEN, lastMove: null }];
    if (!gameDetail?.moves.length) return frames;
    const g = new Chess();
    for (const san of gameDetail.moves) {
      try {
        const mv = g.move(san);
        frames.push({ fen: g.fen(), lastMove: { from: mv.from, to: mv.to } });
      } catch {
        break;
      }
    }
    return frames;
  }, [gameDetail?.moves]);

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

  const currentFrame = timeline[viewPly] ?? timeline[0] ?? { fen: DEFAULT_FEN, lastMove: null };
  const currentEval = viewPly > 0 ? (analysis?.moves[viewPly - 1] ?? null) : null;

  const bestMoveArrow = useMemo<BoardArrow | null>(() => {
    if (!currentEval?.best_move || currentEval.best_move === currentEval.san) return null;
    try {
      const g = new Chess(currentEval.fen_before);
      const mv = g.move(currentEval.best_move);
      return { from: mv.from, to: mv.to, color: "rgba(16, 185, 129, 0.88)" };
    } catch {
      return null;
    }
  }, [currentEval]);

  if (loadingGame) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
        <span>Loading game replay...</span>
      </div>
    );
  }

  if (gameError || !gameDetail) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-4">
        <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          Game not found or unable to load game details.
        </div>
        <Link to="/" className="inline-flex text-xs text-amber-400 hover:underline">
          ← Back to Dashboard
        </Link>
      </div>
    );
  }

  const openingTitle = formatOpeningText(gameDetail.opening_name ?? gameDetail.opening_eco ?? "Standard Game");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 game-review-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Post-Game Engine Review</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">{openingTitle}</h1>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            Color: {gameDetail.player_color} • Result: {gameDetail.result} • {String(gameDetail.move_count)} moves
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setOrientation((o) => (o === "white" ? "black" : "white"));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Flip Board
          </button>

          <Link
            to={`/sparring?mode=weakness_targeting&focus=${encodeURIComponent(openingTitle)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition"
          >
            <Swords className="w-3.5 h-3.5" />
            Practice Similar Line
          </Link>

          <Link
            to="/"
            className="inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-300 transition"
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Board + Eval Bar */}
        <div className="lg:col-span-7 flex items-start justify-center gap-3">
          <EvalBar
            centipawns={currentEval?.centipawns ?? 0}
            mate={currentEval?.mate ?? null}
            orientation={orientation}
          />
          <div className="w-full max-w-[520px] rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/20">
            <Chessboard
              fen={currentFrame.fen}
              orientation={orientation}
              {...boardProps}
              disabled
              lastMove={lastMoveHighlight(currentFrame.lastMove)}
              hintArrow={bestMoveArrow}
              onMove={() => {}}
            />
            {showMaterial && (
              <div className="flex items-center justify-between mt-2 px-1">
                <CapturedPieces fen={currentFrame.fen} side={orientation === "white" ? "black" : "white"} />
                <CapturedPieces fen={currentFrame.fen} side={orientation} />
              </div>
            )}
          </div>
        </div>

        {/* Analysis Sidebar */}
        <aside className="lg:col-span-5 space-y-4">
          {analysis ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <div className="text-[11px] text-slate-400 uppercase">White Accuracy</div>
                  <div className="text-xl font-extrabold font-mono text-slate-100">
                    {String(analysis.accuracy_white)}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                  <div className="text-[11px] text-slate-400 uppercase">Black Accuracy</div>
                  <div className="text-xl font-extrabold font-mono text-slate-100">
                    {String(analysis.accuracy_black)}%
                  </div>
                </div>
              </div>

              <EvalSparkline
                points={analysis.moves.map((m) => ({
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

              {currentEval ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-100">
                      Ply {String(currentEval.ply)}: {currentEval.san}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                        CLASSIFICATION_STYLES[currentEval.classification] ??
                        "bg-slate-800 text-slate-300 border-slate-700"
                      }`}
                    >
                      {currentEval.classification}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400 font-mono text-[11px]">
                    <span>Eval: {formatEvalLabel(currentEval.centipawns ?? null, currentEval.mate ?? null)}</span>
                    <span>Loss: {String(currentEval.cp_loss)} cp</span>
                  </div>
                  {currentEval.best_move && currentEval.best_move !== currentEval.san && (
                    <div className="text-emerald-400 text-[11px] font-mono">
                      Engine preference before move: {currentEval.best_move}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Select any move below or on the chart to inspect Stockfish accuracy and best alternatives.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-2">
                {loadingAnalysis && <Loader2 className="w-4 h-4 animate-spin text-amber-400" />}
                {loadingAnalysis ? "Evaluating game plies..." : "Analysis unavailable."}
              </span>
              {!loadingAnalysis && (
                <button
                  type="button"
                  onClick={() => {
                    void runAnalysis();
                  }}
                  className="text-amber-400 underline"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {Object.keys(gameDetail.tactical_motifs).length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Detected Tactical Patterns</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(gameDetail.tactical_motifs).map(([k, v]) => (
                  <span
                    key={k}
                    className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-200 font-mono"
                  >
                    {k.replace(/_/g, " ")}: {String(v)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <GameExportMenu
            moves={gameDetail.moves}
            currentFen={currentFrame.fen}
            headers={{
              White: gameDetail.player_color === "white" ? "You" : "Opponent",
              Black: gameDetail.player_color === "black" ? "You" : "Opponent",
              ECO: gameDetail.opening_eco ?? null,
              Opening: gameDetail.opening_name ?? null,
            }}
            filenameParts={["review", gameDetail.opening_name ?? ""]}
          />

          <div className="h-[290px]">
            <MoveHistory
              moves={gameDetail.moves}
              currentPly={viewPly}
              onSelectPly={(ply) => {
                setViewPly(ply);
              }}
              onFlipBoard={() => {
                setOrientation((o) => (o === "white" ? "black" : "white"));
              }}
              pgnText={gameDetail.pgn}
            />
          </div>
        </aside>
      </main>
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
