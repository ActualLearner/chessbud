import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Swords, Flag, Lightbulb, Trophy, Sparkles, X } from "lucide-react";
import { soundEffects } from "../utils/sound";
import { motion, AnimatePresence } from "framer-motion";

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

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const isPlayerTurn =
    (turn === "white" && playerColor === "white") ||
    (turn === "black" && playerColor === "black");

  const modeLabel = sessionData?.mode
    ? sessionData.mode
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "Freeform";

  /** Tier → colour tokens (badge bg / text / border) */
  const tierColors: Record<
    number,
    { badge: string; text: string; border: string; bg: string }
  > = {
    1: {
      badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      text: "text-amber-200",
      border: "border-amber-700/30",
      bg: "bg-amber-950/20",
    },
    2: {
      badge: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
      text: "text-yellow-100",
      border: "border-yellow-800/30",
      bg: "bg-yellow-950/20",
    },
    3: {
      badge: "bg-orange-500/20 text-orange-300 border-orange-500/30",
      text: "text-orange-100",
      border: "border-orange-800/30",
      bg: "bg-orange-950/20",
    },
    4: {
      badge: "bg-rose-500/20 text-rose-300 border-rose-500/30",
      text: "text-rose-100",
      border: "border-rose-800/30",
      bg: "bg-rose-950/20",
    },
  };

  const tierLabels: Record<number, string> = {
    1: "Principle",
    2: "Nudge",
    3: "Situation",
    4: "Best Move",
  };

  /** Build paired move rows for the history table */
  const movePairs: Array<{ idx: number; white: string; black?: string }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    const white = moves[i];
    if (white !== undefined) {
      const pair: { idx: number; white: string; black?: string } = { idx: i / 2 + 1, white };
      const black = moves[i + 1];
      if (black !== undefined) pair.black = black;
      movePairs.push(pair);
    }
  }

  // ─── JSX ────────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#09090b] sparring-session-page">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

        {/* ── Session Header ───────────────────────────────────────────────── */}
        <header
          className="
            flex items-center justify-between h-11
            bg-[#0c0f15]/80 backdrop-blur-sm
            rounded-2xl border border-white/[0.05]
            px-5 mb-6
            session-header
          "
        >
          {/* Left: mode badge + turn indicator */}
          <div className="flex items-center gap-3 session-meta">
            <div className="flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-amber-500" />
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/25">
                {modeLabel}
              </span>
            </div>

            <div className="w-px h-4 bg-white/[0.07]" />

            {/* Turn indicator */}
            {!isGameOver && (
              isPlayerTurn ? (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Your Turn
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400/80">
                  {/* Tiny amber spinner */}
                  <svg
                    className="w-3 h-3 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path
                      d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"
                      strokeLinecap="round"
                    />
                  </svg>
                  Thinking…
                </span>
              )
            )}

            {isGameOver && (
              <span className="text-[11px] font-medium text-white/40 uppercase tracking-widest">
                Game Over
              </span>
            )}
          </div>

          {/* Right: focus area + opponent-informed banner */}
          <div className="flex items-center gap-3">
            {sessionData?.focus_area && (
              <span className="text-[11px] text-white/40">
                Focus:{" "}
                <strong className="text-amber-400/90 font-medium">
                  {sessionData.focus_area}
                </strong>
              </span>
            )}

            {sessionData?.mode === "opponent_informed" && sessionData.scouted_username && (
              <div
                role="status"
                data-testid="opponent-informed-banner"
                className="
                  inline-flex items-center gap-1.5
                  px-3 py-1 rounded-full
                  bg-amber-500/10 border border-amber-500/20
                  text-amber-300 text-[11px] font-semibold
                "
              >
                🎯 vs <strong>{sessionData.scouted_username}</strong>
              </div>
            )}
          </div>
        </header>

        {/* ── Error banner ─────────────────────────────────────────────────── */}
        <AnimatePresence>
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="
                flex items-center justify-between gap-3
                px-4 py-2.5 mb-4 rounded-xl
                bg-amber-500/8 border border-amber-500/20
                text-amber-300 text-xs
                error-message
              "
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => { setError(null); }}
                className="shrink-0 p-0.5 rounded-md hover:bg-amber-500/15 text-amber-400/60 hover:text-amber-300 transition"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Game Over Banner ─────────────────────────────────────────────── */}
        <AnimatePresence>
          {isGameOver && (
            <motion.div
              role="status"
              data-testid="game-over-banner"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              className="
                relative overflow-hidden mb-6
                rounded-2xl border border-amber-500/20
                bg-gradient-to-br from-[#110a00] via-[#0c0f15] to-[#09090b]
                p-6
                game-over-banner
              "
            >
              {/* Subtle amber glow line at top */}
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-500/50 to-transparent" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 shrink-0">
                    <Trophy className="w-6 h-6 text-amber-400" />
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-white/30 mb-0.5">
                      Game Over
                    </p>
                    <h2 className="text-xl font-bold tracking-tight text-white">
                      {reason ?? "Match Concluded"}
                    </h2>
                    <p className="mt-1 text-sm text-white/50">
                      Result:{" "}
                      <span className="font-mono text-amber-400 font-semibold">
                        {result ?? "—"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 game-over-actions">
                  <button
                    type="button"
                    className="
                      px-4 py-2.5 rounded-xl text-xs font-bold
                      bg-amber-500 hover:bg-amber-400
                      active:scale-[0.98]
                      text-[#09090b] shadow-lg shadow-amber-500/20
                      transition-all
                      btn-primary
                    "
                    onClick={() => { void navigate("/sparring"); }}
                  >
                    New Session
                  </button>
                  <button
                    type="button"
                    className="
                      px-4 py-2.5 rounded-xl text-xs font-semibold
                      border border-white/[0.08] bg-white/[0.03]
                      hover:bg-white/[0.06] active:scale-[0.98]
                      text-white/60 hover:text-white/90
                      transition-all
                      btn-secondary
                    "
                    onClick={() => { void navigate("/"); }}
                  >
                    Dashboard
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Main Grid ────────────────────────────────────────────────────── */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start game-container">

          {/* ── Board Column ───────────────────────────────────────────────── */}
          <div className="lg:col-span-7 flex flex-col items-center">
            {/*
              Wooden frame wrapper:
              Outer ring → dark walnut   (#0c0a08)
              Inner ring → subtle amber edge
              Then the board itself with warm squares
            */}
            <div
              className="
                w-full max-w-[540px]
                rounded-2xl p-3
                bg-[#0c0a08]
                border border-amber-900/20
                shadow-[0_0_60px_rgba(180,100,20,0.08)]
                board-wrapper
              "
            >
              {/* Inner inset ring */}
              <div className="rounded-xl overflow-hidden ring-1 ring-amber-900/30">
                <Chessboard
                  position={fen}
                  onPieceDrop={handlePieceDrop}
                  boardOrientation={playerColor === "black" ? "black" : "white"}
                  customDarkSquareStyle={{ backgroundColor: "#3d2b1f" }}
                  customLightSquareStyle={{ backgroundColor: "#f0d9b5" }}
                />
              </div>
            </div>
          </div>

          {/* ── Sidebar ────────────────────────────────────────────────────── */}
          <aside className="lg:col-span-5 space-y-4 game-sidebar">

            {/* Controls row */}
            <div className="flex items-center gap-2.5 game-controls">
              {/* Hint button — full width amber gradient */}
              <button
                type="button"
                data-testid="hint-button"
                disabled={isGameOver || currentTier >= 4}
                onClick={handleRequestHint}
                className="
                  flex-1 inline-flex items-center justify-center gap-2
                  py-2.5 px-4 rounded-xl
                  text-xs font-bold
                  bg-gradient-to-r from-amber-500 to-amber-600
                  hover:from-amber-400 hover:to-amber-500
                  active:scale-[0.98]
                  text-[#09090b]
                  shadow-lg shadow-amber-500/15
                  disabled:opacity-35 disabled:cursor-not-allowed
                  transition-all
                  btn-hint
                "
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>
                  {currentTier >= 4 ? "Max Hints" : "Request Hint"}
                </span>
                {/* Tier progress badge */}
                <span
                  className="
                    ml-0.5 px-1.5 py-0.5 rounded-md
                    text-[10px] font-semibold
                    bg-black/20 text-amber-100/80
                  "
                >
                  {currentTier}/4
                </span>
              </button>

              {/* Resign — ghost red */}
              <button
                type="button"
                disabled={isGameOver}
                onClick={handleResign}
                className="
                  inline-flex items-center gap-1.5
                  py-2.5 px-3.5 rounded-xl
                  text-xs font-semibold
                  border border-red-500/25 bg-red-500/[0.07]
                  hover:bg-red-500/15 hover:border-red-500/40
                  active:scale-[0.98]
                  text-red-400
                  disabled:opacity-35 disabled:cursor-not-allowed
                  transition-all
                  btn-danger
                "
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Resign</span>
              </button>
            </div>

            {/* ── Progressive Hints ──────────────────────────────────────── */}
            <section
              aria-label="Progressive Hints"
              className="
                bg-[#0f1117] border border-white/[0.06]
                rounded-2xl p-5 space-y-4
                hints-section
              "
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-400/80">
                  <Lightbulb className="w-3.5 h-3.5" />
                  Coaching Hints
                </h3>
                <span className="text-[11px] font-mono text-white/25">
                  {currentTier}/4
                </span>
              </div>

              {hintsHistory.length === 0 ? (
                <p className="text-xs text-white/30 italic py-1 no-hints">
                  No hints yet. Click &ldquo;Request Hint&rdquo; for guidance.
                </p>
              ) : (
                <div
                  className="space-y-3 max-h-[280px] overflow-y-auto pr-1 hints-list"
                  data-testid="hints-list"
                >
                  <AnimatePresence initial={false}>
                    {hintsHistory.map((hint, idx) => {
                      const tcRaw = tierColors[hint.tier] ?? tierColors[1];
                      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                      const tc = tcRaw!;
                      return (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 8, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{
                            type: "spring",
                            stiffness: 300,
                            damping: 26,
                            delay: 0.04,
                          }}
                          className={`
                            p-3.5 rounded-xl border space-y-2 text-xs
                            ${tc.bg} ${tc.border}
                            hint-card hint-tier-${String(hint.tier)}
                          `}
                          data-testid={`hint-tier-${String(hint.tier)}`}
                        >
                          {/* Badge row */}
                          <div className="flex items-center justify-between gap-2 hint-header">
                            <span
                              className={`
                                px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider
                                border ${tc.badge}
                                hint-tier-badge
                              `}
                            >
                              Tier {hint.tier}
                            </span>
                            <span className="text-[10px] uppercase font-mono text-white/30 hint-type">
                              {tierLabels[hint.tier] ?? ""}
                            </span>
                          </div>

                          {/* Hint body */}
                          <p className={`leading-relaxed ${tc.text} hint-text`}>
                            {hint.text}
                          </p>

                          {hint.move && (
                            <p className="font-mono text-amber-300 font-semibold hint-move">
                              <strong>Move:</strong>{" "}
                              <code className="bg-amber-500/10 px-1 py-0.5 rounded">
                                {hint.move}
                              </code>
                            </p>
                          )}
                          {hint.justification && (
                            <p className="text-white/35 text-[11px] leading-relaxed hint-justification">
                              {hint.justification}
                            </p>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </section>

            {/* ── Mid-Game Prompting ─────────────────────────────────────── */}
            {midGamePromptingEnabled && !isGameOver && (
              <section
                aria-label="Mid-Game Prompting"
                className="
                  bg-[#0f1117] border border-white/[0.06]
                  rounded-2xl p-5 space-y-3
                  mid-game-prompt-section
                "
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400/70" />
                  <h3 className="text-[11px] font-bold uppercase tracking-widest text-white/60">
                    Mid-Game Prompting
                  </h3>
                </div>

                <p className="text-[11px] text-white/30 prompt-hint">
                  Redirect the Director&rsquo;s move bias in real time.
                </p>

                {activePrompt && (
                  <div className="px-3 py-2 rounded-xl bg-amber-500/8 border border-amber-500/20 text-amber-300 text-[11px] active-prompt-badge">
                    Active:{" "}
                    <em className="text-amber-200/80">&ldquo;{activePrompt}&rdquo;</em>
                  </div>
                )}

                <form
                  onSubmit={(e) => { handleSendPrompt(e); }}
                  className="flex items-center gap-2 mid-game-prompt-form"
                >
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => { setPromptInput(e.target.value); }}
                    placeholder="e.g. Steer toward queenside attack…"
                    aria-label="Mid-game prompt input"
                    className="
                      flex-1 rounded-xl
                      border border-white/[0.07] bg-white/[0.04]
                      px-3 py-2
                      text-xs text-white/80 placeholder-white/20
                      focus:border-amber-500/50 focus:outline-none focus:bg-white/[0.06]
                      transition
                    "
                  />
                  <button
                    type="submit"
                    disabled={!promptInput.trim()}
                    className="
                      shrink-0 px-3 py-2 rounded-xl
                      bg-amber-500 hover:bg-amber-400
                      active:scale-[0.98]
                      text-[#09090b] font-bold text-xs
                      shadow-md shadow-amber-500/15
                      disabled:opacity-35 disabled:cursor-not-allowed
                      transition-all
                    "
                  >
                    Send
                  </button>
                </form>
              </section>
            )}

            {/* ── Move History ───────────────────────────────────────────── */}
            <div
              className="
                bg-[#0f1117] border border-white/[0.06]
                rounded-2xl p-5 space-y-3
                move-history
              "
            >
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-white/40">
                Move History
              </h3>

              {moves.length === 0 ? (
                <p className="text-xs text-white/25 italic py-1 no-moves">
                  No moves played yet.
                </p>
              ) : (
                <div className="max-h-[220px] overflow-y-auto">
                  <table className="w-full text-xs font-mono moves-list">
                    <thead>
                      <tr className="text-[10px] text-white/20 uppercase tracking-widest border-b border-white/[0.05]">
                        <th className="pb-2 pr-3 text-right w-8 font-medium">#</th>
                        <th className="pb-2 pr-3 text-left font-medium">White</th>
                        <th className="pb-2 text-left font-medium">Black</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movePairs.map((pair, rowIdx) => (
                        <tr
                          key={pair.idx}
                          className={`
                            move-entry
                            ${rowIdx % 2 === 0 ? "bg-white/[0.015]" : ""}
                          `}
                        >
                          <td className="py-1 pr-3 text-right text-white/20">
                            {pair.idx}.
                          </td>
                          <td className="py-1 pr-3 text-white/75 hover:text-white transition">
                            {pair.white}
                          </td>
                          <td className="py-1 text-white/55 hover:text-white/80 transition">
                            {pair.black ?? ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </aside>
        </main>
      </div>
    </div>
  );
}
