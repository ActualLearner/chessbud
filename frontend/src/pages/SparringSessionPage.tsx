import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Swords, Flag, Lightbulb, Trophy, Sparkles } from "lucide-react";
import { soundEffects } from "../utils/sound";

export function SparringSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const gameRef = useRef<Chess>(new Chess());
  const socketRef = useRef<WebSocket | null>(null);

  const [fen, setFen] = useState<string>("start");
  const [turn, setTurn] = useState<"white" | "black">("white");
  const [moves, setMoves] = useState<string[]>([]);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [result, setResult] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mid-game prompting state
  const [promptInput, setPromptInput] = useState<string>("");
  const [activePrompt, setActivePrompt] = useState<string | null>(null);

  // Progressive hints state
  interface HintItem {
    tier: number;
    text: string;
    move?: string | undefined;
    justification?: string | undefined;
  }
  const [currentTier, setCurrentTier] = useState<number>(0);
  const [hintsHistory, setHintsHistory] = useState<HintItem[]>([]);

  // Fetch session metadata to know player color, mode, and mid-game prompting setting
  const { data: sessionData } = useQuery({
    queryKey: ["sparring-session", sessionId],
    queryFn: async () => {
      if (!sessionId) return null;
      const res = await api.GET("/api/sparring/sessions/{session_id}", {
        params: { path: { session_id: sessionId } },
      });
      return res.data ?? null;
    },
    enabled: Boolean(sessionId),
  });

  const playerColor = sessionData?.player_color ?? "white";
  const midGamePromptingEnabled = sessionData?.mid_game_prompting_enabled ?? false;

  useEffect(() => {
    if (!sessionId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const ws = new WebSocket(`${protocol}//${host}/ws/sparring/${sessionId}`);
    socketRef.current = ws;

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as {
          type: string;
          fen?: string;
          san?: string;
          turn?: "white" | "black";
          result?: string;
          reason?: string;
          message?: string;
          text?: string;
          tier?: number;
          move?: string;
          justification?: string;
        };

        if (data.type === "init" && data.fen) {
          gameRef.current.load(data.fen);
          setFen(data.fen);
          if (data.turn) setTurn(data.turn);
        } else if (data.type === "move" && data.fen && data.san) {
          gameRef.current.load(data.fen);
          setFen(data.fen);
          setTurn(gameRef.current.turn() === "w" ? "white" : "black");
          setMoves((prev) => [...prev, data.san as string]);
          setCurrentTier(0);
          soundEffects.playMove();
        } else if (data.type === "hint" && typeof data.tier === "number" && data.text) {
          setCurrentTier(data.tier);
          const newHint: HintItem = {
            tier: data.tier,
            text: data.text,
            ...(data.move ? { move: data.move } : {}),
            ...(data.justification ? { justification: data.justification } : {}),
          };
          setHintsHistory((prev) => [...prev, newHint]);
          soundEffects.playHint();
        } else if (data.type === "hint_unavailable") {
          if (data.reason === "already_at_max") {
            setError("All 4 hint tiers have already been delivered for this ply.");
          } else if (data.reason === "previous_tier_required") {
            setError("You must unlock the previous hint tier first.");
          }
        } else if (data.type === "game_over") {
          setIsGameOver(true);
          setResult(data.result ?? null);
          setReason(data.reason ?? null);
          soundEffects.playCheck();
        } else if (data.type === "prompt_acknowledged" && data.text) {
          setActivePrompt(data.text);
        } else if (data.type === "error") {
          setError(data.message ?? "An error occurred during sparring.");
        }
      } catch {
        setError("Failed to parse server message.");
      }
    };

    ws.onerror = () => {
      setError("WebSocket connection failed.");
    };

    return () => {
      ws.close();
    };
  }, [sessionId]);

  const handlePieceDrop = (sourceSquare: string, targetSquare: string): boolean => {
    if (isGameOver) return false;

    const isPlayerTurn =
      (turn === "white" && playerColor === "white") ||
      (turn === "black" && playerColor === "black");

    if (!isPlayerTurn) return false;

    try {
      const move = gameRef.current.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q",
      });

      const newFen = gameRef.current.fen();
      setFen(newFen);
      setTurn(gameRef.current.turn() === "w" ? "white" : "black");
      setMoves((prev) => [...prev, move.san]);
      setCurrentTier(0);

      socketRef.current?.send(
        JSON.stringify({
          type: "move",
          san: move.san,
        })
      );
      soundEffects.playMove();
      return true;
    } catch {
      return false;
    }
  };

  const handleRequestHint = () => {
    if (isGameOver || currentTier >= 4) return;
    setError(null);
    socketRef.current?.send(
      JSON.stringify({
        type: "hint_request",
      })
    );
  };

  const handleResign = () => {
    if (isGameOver) return;
    socketRef.current?.send(
      JSON.stringify({
        type: "resign",
      })
    );
  };

  const handleSendPrompt = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || isGameOver) return;

    const trimmed = promptInput.trim();
    socketRef.current?.send(
      JSON.stringify({
        type: "prompt",
        text: trimmed,
      })
    );
    setActivePrompt(trimmed);
    setPromptInput("");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sparring-session-page">
      {/* Session Header */}
      <header className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-lg mb-6 session-header backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-100 flex items-center gap-2">
              <Swords className="w-5 h-5 text-amber-400" />
              Sparring Session
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 session-meta">
              <span>
                Mode: <strong className="text-slate-200 capitalize">{sessionData?.mode ?? "Freeform"}</strong>
              </span>
              <span>•</span>
              <span>
                Playing as: <strong className="text-slate-200 capitalize">{playerColor}</strong>
              </span>
              {sessionData?.focus_area && (
                <>
                  <span>•</span>
                  <span>
                    Focus: <strong className="text-amber-400">{sessionData.focus_area}</strong>
                  </span>
                </>
              )}
              <span>•</span>
              <span>
                Turn: <strong className="text-slate-200 capitalize">{turn}</strong>
              </span>
            </div>
          </div>

          {sessionData?.mode === "opponent_informed" && sessionData.scouted_username && (
            <div
              role="status"
              data-testid="opponent-informed-banner"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold shadow-sm"
            >
              <span>🎯 Opponent-Informed — Playing as <strong>{sessionData.scouted_username}</strong></span>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="p-4 mb-6 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs error-message">
          {error}
        </div>
      )}

      {/* Game Over Banner */}
      {isGameOver && (
        <div
          role="status"
          className="p-6 mb-6 rounded-3xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-amber-500/15 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in game-over-banner"
          data-testid="game-over-banner"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-400">
              <Trophy className="w-5 h-5" />
              <h2 className="text-lg font-bold text-slate-100">Game Over: {reason}</h2>
            </div>
            <p className="text-xs text-slate-300">
              Result: <strong className="text-amber-400 font-mono text-sm">{result}</strong>
            </p>
          </div>

          <div className="flex items-center gap-3 game-over-actions">
            <button
              type="button"
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition btn-primary"
              onClick={() => {
                void navigate("/sparring");
              }}
            >
              New Sparring Session
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition btn-secondary"
              onClick={() => {
                void navigate("/");
              }}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      )}

      {/* Main Arena */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start game-container">
        {/* Left Column: Board */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[520px] rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-900 shadow-2xl board-wrapper">
            <Chessboard
              position={fen}
              onPieceDrop={handlePieceDrop}
              boardOrientation={playerColor === "black" ? "black" : "white"}
              customDarkSquareStyle={{ backgroundColor: "#2e3440" }}
              customLightSquareStyle={{ backgroundColor: "#eceff4" }}
            />
          </div>
        </div>

        {/* Right Column: Coaching & History */}
        <aside className="lg:col-span-5 space-y-6 game-sidebar">
          {/* Controls */}
          <div className="flex items-center gap-3 game-controls">
            <button
              type="button"
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 disabled:opacity-40 transition btn-hint"
              data-testid="hint-button"
              disabled={isGameOver || currentTier >= 4}
              onClick={handleRequestHint}
            >
              <Lightbulb className="w-4 h-4" />
              <span>
                {currentTier >= 4
                  ? "Max Hints Reached (4/4)"
                  : `Request Hint (${String(currentTier)}/4)`}
              </span>
            </button>

            <button
              type="button"
              className="inline-flex items-center gap-1.5 py-3 px-4 rounded-xl text-xs font-semibold border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-300 disabled:opacity-40 transition btn-danger"
              disabled={isGameOver}
              onClick={handleResign}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Resign</span>
            </button>
          </div>

          {/* Progressive Hints Section */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4 hints-section" aria-label="Progressive Hints">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
                <Lightbulb className="w-3.5 h-3.5" />
                Coaching Hints ({currentTier}/4)
              </h3>
            </div>

            {hintsHistory.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2 no-hints">
                No hints requested yet this game. Need guidance? Click Request Hint.
              </p>
            ) : (
              <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1 hints-list" data-testid="hints-list">
                {hintsHistory.map((hint, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border border-slate-700/80 bg-slate-850 space-y-1.5 text-xs hint-card hint-tier-${String(hint.tier)}`}
                    data-testid={`hint-tier-${String(hint.tier)}`}
                  >
                    <div className="flex items-center justify-between gap-2 hint-header">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30 hint-tier-badge">
                        Tier {hint.tier}
                      </span>
                      {hint.tier === 1 && <span className="text-[10px] text-slate-400 uppercase font-mono hint-type">Principle</span>}
                      {hint.tier === 2 && <span className="text-[10px] text-slate-400 uppercase font-mono hint-type">Nudge</span>}
                      {hint.tier === 3 && <span className="text-[10px] text-slate-400 uppercase font-mono hint-type">Situation</span>}
                      {hint.tier === 4 && <span className="text-[10px] text-slate-400 uppercase font-mono hint-type">Best Move</span>}
                    </div>
                    <p className="text-slate-200 leading-relaxed hint-text">{hint.text}</p>
                    {hint.move && (
                      <p className="font-mono text-amber-300 font-semibold hint-move">
                        <strong>Move:</strong> <code>{hint.move}</code>
                      </p>
                    )}
                    {hint.justification && (
                      <p className="text-slate-400 text-[11px] hint-justification">{hint.justification}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Mid-Game Steering Section */}
          {midGamePromptingEnabled && !isGameOver && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3 mid-game-prompt-section" aria-label="Mid-Game Prompting">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Mid-Game Prompting
                </h3>
              </div>
              <p className="text-xs text-slate-400 prompt-hint">Redirect the Director's move bias in real time.</p>
              {activePrompt && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs active-prompt-badge">
                  Active Steering: <em>"{activePrompt}"</em>
                </div>
              )}
              <form
                onSubmit={(e) => {
                  handleSendPrompt(e);
                }}
                className="flex items-center gap-2 mid-game-prompt-form"
              >
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => {
                    setPromptInput(e.target.value);
                  }}
                  placeholder="e.g. Steer toward queenside attack..."
                  aria-label="Mid-game prompt input"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!promptInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow disabled:opacity-40 transition"
                >
                  Send Prompt
                </button>
              </form>
            </section>
          )}

          {/* Move History */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3 move-history">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Move History</h3>
            {moves.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2 no-moves">No moves played yet.</p>
            ) : (
              <ol className="flex flex-wrap gap-2 text-xs font-mono moves-list">
                {moves.map((san, idx) => (
                  <li key={idx} className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700/80 text-slate-200 move-entry">
                    <span className="text-slate-400 mr-1">{idx + 1}.</span>
                    <span>{san}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
