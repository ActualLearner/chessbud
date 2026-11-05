import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Chess, DEFAULT_FEN } from "../chess";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { Chessboard, type MovePayload } from "../components/Chessboard/Chessboard";
import {
  CheckCircle2,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from "../components/UI/Icons";
import { launchConfetti } from "../utils/confetti";
import { soundEffects } from "../utils/sound";
import { useBoardPreferences } from "../hooks/useBoardPreferences";

type PuzzlePublic = components["schemas"]["PuzzlePublic"];

export function PuzzleTrainer() {
  const { boardProps, lastMoveHighlight } = useBoardPreferences();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"all" | "personal" | "unsolved">("all");
  const [playedSan, setPlayedSan] = useState<string[]>([]);
  const [currentFen, setCurrentFen] = useState<string>(DEFAULT_FEN);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [statusState, setStatusState] = useState<"playing" | "solved" | "wrong">("playing");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const replyTimerRef = useRef<number | null>(null);

  const {
    data: puzzleStats,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["puzzles"],
    queryFn: async () => {
      const res = await api.GET("/api/puzzles");
      return res.data ?? null;
    },
  });

  const filteredPuzzles = useMemo<PuzzlePublic[]>(() => {
    const list = puzzleStats?.puzzles ?? [];
    if (filterMode === "personal") return list.filter((p) => p.is_personal);
    if (filterMode === "unsolved") return list.filter((p) => !p.solved_by_player);
    return list;
  }, [puzzleStats?.puzzles, filterMode]);

  const activePuzzle: PuzzlePublic | null =
    filteredPuzzles.find((p) => p.id === selectedId) ?? filteredPuzzles[0] ?? null;

  const activePuzzleId = activePuzzle?.id ?? null;
  const activePuzzleFen = activePuzzle?.fen ?? null;

  useEffect(() => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    if (activePuzzleId && activePuzzleFen) {
      setCurrentFen(activePuzzleFen);
      setPlayedSan([]);
      setLastMove(null);
      setStatusState("playing");
      setFeedback(null);
      setShowHint(false);
    }
    return () => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
    };
  }, [activePuzzleId, activePuzzleFen]);

  const sideToMove = useMemo<"white" | "black">(() => {
    if (!activePuzzle) return "white";
    const turnPart = activePuzzle.fen.split(" ")[1];
    return turnPart === "b" ? "black" : "white";
  }, [activePuzzle]);

  const currentBoardTurn = useMemo<"white" | "black">(() => {
    const turnPart = currentFen.split(" ")[1];
    return turnPart === "b" ? "black" : "white";
  }, [currentFen]);

  const handleResetPuzzle = () => {
    if (!activePuzzle) return;
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
    }
    setCurrentFen(activePuzzle.fen);
    setPlayedSan([]);
    setLastMove(null);
    setStatusState("playing");
    setFeedback(null);
  };

  const handleGenerateFromGames = async () => {
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await api.POST("/api/puzzles/generate");
      const created = res.data?.created_count ?? 0;
      await refetch();
      if (created > 0) {
        setFilterMode("personal");
        setFeedback(`Extracted ${String(created)} tactical puzzle(s) from your game blunders.`);
      } else {
        setFeedback(
          "No new tactical puzzles found yet — import or play more games on your Dashboard."
        );
      }
    } catch {
      setFeedback("Unable to scan games right now.");
    } finally {
      setGenerating(false);
    }
  };

  const handleMove = async (payload: MovePayload) => {
    if (!activePuzzle || statusState === "solved" || submitting) return;
    if (currentBoardTurn !== sideToMove) return;

    const chess = new Chess(currentFen);
    let movedSan = payload.san ?? "";
    let moveResult: { san: string; from: string; to: string };
    try {
      const input: { from: string; to: string; promotion?: string } = {
        from: payload.from,
        to: payload.to,
      };
      if (payload.promotion) input.promotion = payload.promotion;
      moveResult = chess.move(input);
      movedSan = moveResult.san;
    } catch {
      return;
    }

    const prevFen = currentFen;
    const prevLast = lastMove;
    const nextSequence = [...playedSan, movedSan];

    setCurrentFen(chess.fen());
    setLastMove({ from: moveResult.from, to: moveResult.to });
    setPlayedSan(nextSequence);
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await api.POST("/api/puzzles/{puzzle_id}/attempt", {
        params: { path: { puzzle_id: activePuzzle.id } },
        body: { moves: nextSequence },
      });

      const outcome = res.data;
      if (!outcome) {
        setCurrentFen(prevFen);
        setLastMove(prevLast);
        setPlayedSan(playedSan);
        setFeedback("Could not validate move with server.");
        return;
      }

      if (outcome.status === "solved") {
        setStatusState("solved");
        setFeedback(outcome.explanation ?? "Puzzle solved!");
        soundEffects.playGameOver();
        launchConfetti();
        void refetch();
      } else if (outcome.status === "continue" && outcome.next_move) {
        soundEffects.playMove();
        const forcedReply = outcome.next_move;
        replyTimerRef.current = window.setTimeout(() => {
          const sim = new Chess(chess.fen());
          try {
            const replyRes = sim.move(forcedReply);
            setCurrentFen(sim.fen());
            setLastMove({ from: replyRes.from, to: replyRes.to });
            setPlayedSan([...nextSequence, replyRes.san]);
            soundEffects.playMove();
          } catch {
            // ignore illegal local simulation fallback
          }
        }, 260);
      } else {
        setStatusState("wrong");
        soundEffects.playMove();
        setFeedback(
          outcome.explanation
            ? `Not the strongest move. Hint: ${outcome.explanation}`
            : "Not quite — reset and look for a more forcing continuation."
        );
        void refetch();
      }
    } catch {
      setCurrentFen(prevFen);
      setLastMove(prevLast);
      setPlayedSan(playedSan);
      setFeedback("Failed to submit puzzle move.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceNext = () => {
    if (!activePuzzle || filteredPuzzles.length <= 1) return;
    const idx = filteredPuzzles.findIndex((p) => p.id === activePuzzle.id);
    const next = filteredPuzzles[(idx + 1) % filteredPuzzles.length];
    if (next) setSelectedId(next.id);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 puzzle-trainer-page">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-2">
            <Target className="w-3.5 h-3.5" />
            <span>Closed-Loop Tactical Pattern Trainer</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">Tactical Puzzles</h1>
          <p className="text-xs text-slate-400 mt-1">
            Train classic motifs and automatically generate personalized tactics from blunders in your real games.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {puzzleStats && (
            <div className="flex items-center gap-3 px-4 py-2 rounded-xl border border-slate-800 bg-[#0f1117] text-xs font-mono">
              <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                <Trophy className="w-3.5 h-3.5" />
                Rating: {String(puzzleStats.tactical_rating)}
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-400">
                Solved: {String(puzzleStats.total_solved)}
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={generating}
            onClick={() => {
              void handleGenerateFromGames();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{generating ? "Scanning Games..." : "Extract From My Games"}</span>
          </button>
        </div>
      </header>

      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-3 text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          <span>Loading tactical puzzles...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Puzzle Queue */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ["all", "All"],
                  ["personal", "From Your Games"],
                  ["unsolved", "Unsolved"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilterMode(key);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    filterMode === key
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                      : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredPuzzles.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No puzzles match this filter.
                </p>
              ) : (
                filteredPuzzles.map((p) => {
                  const isActive = activePuzzle?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(p.id);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition space-y-1 ${
                        isActive
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-slate-800/70 bg-white/[0.01] hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-amber-400 font-bold">
                          {p.is_personal ? "PERSONAL" : p.difficulty.toUpperCase()} •{" "}
                          {String(p.rating)}
                        </span>
                        {p.solved_by_player && (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> Solved
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-100">{p.title}</div>
                      <div className="text-[11px] text-slate-400">{p.motif}</div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Interactive Board + Controls */}
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {activePuzzle ? (
              <>
                <div className="md:col-span-7 flex flex-col items-center space-y-3">
                  <div className="w-full max-w-[480px] flex items-center justify-between text-xs px-1">
                    <span className="font-mono font-semibold text-slate-200">
                      {sideToMove === "white" ? "White to move & win" : "Black to move & win"}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {String(Math.ceil(activePuzzle.solution_length / 2))} move motif
                    </span>
                  </div>

                  <div className="w-full max-w-[480px] rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/25 shadow-xl">
                    <Chessboard
                      fen={currentFen}
                      orientation={sideToMove}
                      {...boardProps}
                      disabled={
                        statusState === "solved" || submitting || currentBoardTurn !== sideToMove
                      }
                      lastMove={lastMoveHighlight(lastMove)}
                      onMove={(mv) => {
                        void handleMove(mv);
                      }}
                    />
                  </div>
                </div>

                <div className="md:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[10px] font-bold uppercase">
                        {activePuzzle.motif}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        Rating {String(activePuzzle.rating)}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-100">{activePuzzle.title}</h2>

                    {feedback && (
                      <div
                        role="status"
                        className={`p-3 rounded-xl border text-xs leading-relaxed ${
                          statusState === "solved"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : statusState === "wrong"
                            ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-200"
                        }`}
                      >
                        {feedback}
                      </div>
                    )}

                    {showHint && statusState !== "solved" && (
                      <div className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-xs text-amber-200">
                        <strong>Hint:</strong> {activePuzzle.hint_text}
                      </div>
                    )}

                    {playedSan.length > 0 && (
                      <div className="text-xs font-mono text-slate-400 bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                        Line played: {playedSan.join(" ")}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResetPuzzle}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Retry
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowHint((h) => !h);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-300 transition"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        {showHint ? "Hide Hint" : "Show Hint"}
                      </button>

                      <button
                        type="button"
                        onClick={handleAdvanceNext}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
                      >
                        Next Puzzle →
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void navigate(
                          `/sparring?mode=freeform&fen=${encodeURIComponent(activePuzzle.fen)}`
                        );
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-700 bg-white/[0.03] hover:bg-white/[0.06] text-xs font-semibold text-slate-200 transition"
                    >
                      <Swords className="w-3.5 h-3.5 text-amber-400" />
                      Spar Engine From This Position
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="md:col-span-12 rounded-2xl border border-slate-800 bg-[#0f1117] p-8 text-center text-xs text-slate-400">
                No puzzles available in this category yet.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
