import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Chess, DEFAULT_FEN, resolvePremove, type Premove } from "../chess";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";
import { Chessboard, type BoardArrow, type BoardTheme, type MovePayload } from "../components/Chessboard/Chessboard";
import { MoveHistory } from "../components/MoveHistory";
import { HintDrawer } from "../components/HintDrawer";
import { Swords, Flag, Lightbulb, Trophy, Sparkles, X, Volume2, VolumeX, RotateCcw, Keyboard, Undo2, Handshake, Repeat, BarChart3 } from "../components/UI/Icons";
import { FadeIn, ScalePop } from "../components/UI/Motion";
import { soundEffects } from "../utils/sound";
import { launchConfetti } from "../utils/confetti";
import type { WsHintMessage } from "../types/api";
import { useBoardPreferences } from "../hooks/useBoardPreferences";
import { useBoardHotkeys } from "../hooks/useBoardHotkeys";
import { ShortcutsHelp } from "../components/ShortcutsHelp";
import { CapturedPieces } from "../components/CapturedPieces";
import { usePreferences, usePreferencesStore } from "../stores/preferences";
import { GameExportMenu } from "../components/GameExportMenu";
import { ChessClock } from "../components/ChessClock";
import { useSparringClock } from "../hooks/useSparringClock";
import { timeLeft, type ClockSide } from "../utils/clock";

interface TimelinePoint {
  fen: string;
  lastMove: { from: string; to: string } | null;
}

/**
 * Keyed by session id so that navigating to another session (for example a
 * rematch) starts from fresh state instead of reusing the finished game's.
 */
export function SparringSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return <SparringSessionView key={sessionId ?? "none"} />;
}

function SparringSessionView() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);

  const gameRef = useRef<Chess>(new Chess());
  const socketRef = useRef<WebSocket | null>(null);
  const transportRef = useRef<"ws" | "http">("ws");
  const initReceivedRef = useRef<boolean>(false);

  const [timeline, setTimeline] = useState<TimelinePoint[]>([
    { fen: DEFAULT_FEN, lastMove: null },
  ]);
  const [moves, setMoves] = useState<string[]>([]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [turn, setTurn] = useState<"white" | "black">("white");
  const [boardOrientation, setBoardOrientation] = useState<"white" | "black">("white");
  const preferences = usePreferences();
  const setPreference = usePreferencesStore((s) => s.setPreference);
  const { boardProps, lastMoveHighlight } = useBoardPreferences();
  const boardTheme = boardProps.theme;
  const soundEnabled = preferences.soundEnabled;

  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [result, setResult] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [savedGameId, setSavedGameId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Mid-game prompting state
  const [promptInput, setPromptInput] = useState<string>("");
  const [activePrompt, setActivePrompt] = useState<string | null>(null);

  // Progressive hints state
  const [currentTier, setCurrentTier] = useState<number>(0);
  const [hintsHistory, setHintsHistory] = useState<WsHintMessage[]>([]);
  const [hintLoading, setHintLoading] = useState<boolean>(false);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);

  // Premove queued while the engine is thinking
  const [premove, setPremove] = useState<Premove | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Takebacks and draw offers
  const [pendingAction, setPendingAction] = useState<"takeback" | "draw_offer" | null>(null);
  const [takebacksUsed, setTakebacksUsed] = useState<number>(0);
  const [drawDeclinedAtPly, setDrawDeclinedAtPly] = useState<number | null>(null);

  // Move waiting for confirmation (when the "Confirm moves" preference is on)
  const [pendingMove, setPendingMove] = useState<{
    payload: MovePayload;
    san: string;
    fen: string;
    lastMove: { from: string; to: string };
  } | null>(null);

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
  const clock = useSparringClock(sessionId, sessionData?.player_color ?? null, () => {
    dispatchMessage({ type: "timeout" });
  });
  const updateTurn = (side: ClockSide) => {
    clock.updateTurn(side);
    setTurn(side);
  };

  const autoFlipForBlack = preferences.autoFlipForBlack;
  useEffect(() => {
    setBoardOrientation(playerColor === "black" && autoFlipForBlack ? "black" : "white");
  }, [playerColor, autoFlipForBlack]);

  const applyServerEvent = (data: {
    type: string;
    fen?: string | undefined;
    san?: string | undefined;
    turn?: "white" | "black" | undefined;
    result?: string | undefined;
    reason?: string | undefined;
    message?: string | undefined;
    text?: string | undefined;
    tier?: number | undefined;
    move?: string | undefined;
    justification?: string | undefined;
    initial_moves?: string[] | undefined;
    start_fen?: string | undefined;
    moves?: string[] | undefined;
    undone?: string[] | undefined;
    game_id?: string | undefined;
  }) => {
    if (data.type === "init" && data.fen) {
      initReceivedRef.current = true;
      setError(null);
      if (data.initial_moves && data.initial_moves.length > 0) {
        const g = new Chess();
        const pts: TimelinePoint[] = [{ fen: DEFAULT_FEN, lastMove: null }];
        for (const san of data.initial_moves) {
          try {
            const mv = g.move(san);
            pts.push({ fen: g.fen(), lastMove: { from: mv.from, to: mv.to } });
          } catch {
            break;
          }
        }
        gameRef.current = g;
        setMoves(g.history());
        setTimeline(pts);
        setViewPly(pts.length - 1);
        updateTurn(g.turn() === "w" ? "white" : "black");
      } else {
        gameRef.current.load(data.fen);
        setTimeline([{ fen: data.fen, lastMove: null }]);
        setMoves([]);
        setViewPly(0);
        updateTurn(data.turn ?? (gameRef.current.turn() === "w" ? "white" : "black"));
      }
    } else if (data.type === "move" && data.fen && data.san) {
      const sanText = data.san;
      // Avoid double-pushing player move already optimistically applied before server echo
      const currentPosKey = gameRef.current.fen().split(" ").slice(0, 2).join(" ");
      const incomingPosKey = data.fen.split(" ").slice(0, 2).join(" ");
      if (
        gameRef.current.history().slice(-1)[0] === sanText &&
        currentPosKey === incomingPosKey
      ) {
        return;
      }

      let lastMoveInfo: { from: string; to: string } | null = null;
      try {
        const res = gameRef.current.move(sanText);
        lastMoveInfo = { from: res.from, to: res.to };
      } catch {
        gameRef.current.load(data.fen);
      }

      const updatedFen = gameRef.current.fen();
      updateTurn(gameRef.current.turn() === "w" ? "white" : "black");
      setMoves((prev) => {
        const next = [...prev, sanText];
        setViewPly(next.length);
        return next;
      });
      setTimeline((prev) => [...prev, { fen: updatedFen, lastMove: lastMoveInfo }]);
      setCurrentTier(0);
      setHintSquare(null);
      setHintArrow(null);
      soundEffects.playMove();
    } else if (data.type === "hint" && typeof data.tier === "number" && data.text) {
      setHintLoading(false);
      const safeTier = Math.min(4, Math.max(1, data.tier)) as 1 | 2 | 3 | 4;
      setCurrentTier(safeTier);
      const newHint: WsHintMessage = {
        type: "hint",
        tier: safeTier,
        text: data.text,
        ...(data.move ? { move: data.move } : {}),
        ...(data.justification ? { justification: data.justification } : {}),
      };
      setHintsHistory((prev) => [...prev, newHint]);
      if (data.move) {
        highlightHintMove(data.move);
      }
      soundEffects.playHint();
    } else if (data.type === "hint_unavailable") {
      setHintLoading(false);
      if (data.reason === "already_at_max") {
        setError("All 4 hint tiers have already been delivered for this ply.");
      } else if (data.reason === "previous_tier_required") {
        setError("You must unlock the previous hint tier first.");
      }
    } else if (data.type === "game_over") {
      clock.finish();
      setHintLoading(false);
      setIsGameOver(true);
      setResult(data.result ?? null);
      setReason(data.reason ?? null);
      setSavedGameId(data.game_id ?? null);
      soundEffects.playGameOver();
      const playerWon =
        (playerColor === "white" && data.result === "1-0") ||
        (playerColor === "black" && data.result === "0-1");
      if (playerWon) {
        launchConfetti();
      }
    } else if (data.type === "takeback" && data.moves) {
      const startFen = data.start_fen ?? DEFAULT_FEN;
      const g = new Chess(startFen);
      const pts: TimelinePoint[] = [{ fen: startFen, lastMove: null }];
      for (const san of data.moves) {
        try {
          const mv = g.move(san);
          pts.push({ fen: g.fen(), lastMove: { from: mv.from, to: mv.to } });
        } catch {
          break;
        }
      }
      gameRef.current = g;
      setMoves(g.history());
      setTimeline(pts);
      setViewPly(pts.length - 1);
      updateTurn(g.turn() === "w" ? "white" : "black");
      setCurrentTier(0);
      setHintSquare(null);
      setHintArrow(null);
      setPendingAction(null);
      setTakebacksUsed((n) => n + 1);
      setNotice(
        data.undone && data.undone.length > 0
          ? `Took back ${data.undone.join(" ")}.`
          : "Move taken back."
      );
    } else if (data.type === "takeback_refused") {
      setPendingAction(null);
      setNotice("There is no move of yours to take back yet.");
    } else if (data.type === "draw_declined") {
      setPendingAction(null);
      setDrawDeclinedAtPly(gameRef.current.history().length);
      setNotice(
        data.reason === "too_early"
          ? "Draw declined: it's too early in the game."
          : "Draw declined: the engine wants to play on."
      );
    } else if (data.type === "prompt_acknowledged" && data.text) {
      setActivePrompt(data.text);
    } else if (data.type === "error") {
      setHintLoading(false);
      setError(data.message ?? "An error occurred during sparring.");
    }
  };

  const sendHttpAction = async (payload: {
    type: string;
    san?: string | null;
    text?: string | null;
    tier?: number | null;
    current_ply_tier?: number;
  }) => {
    if (!sessionId) return false;
    try {
      const res = await api.POST("/api/sparring/sessions/{session_id}/action", {
        params: { path: { session_id: sessionId } },
        body: {
          type: payload.type,
          san: payload.san ?? null,
          text: payload.text ?? null,
          tier: payload.tier ?? null,
          current_ply_tier: payload.current_ply_tier ?? 0,
        },
      });
      if (!res.data?.events) {
        setHintLoading(false);
        return false;
      }
      for (const ev of res.data.events) {
        applyServerEvent(ev as Parameters<typeof applyServerEvent>[0]);
      }
      return true;
    } catch {
      setHintLoading(false);
      return false;
    }
  };

  const applyEventRef = useRef(applyServerEvent);
  applyEventRef.current = applyServerEvent;
  const sendHttpRef = useRef(sendHttpAction);
  sendHttpRef.current = sendHttpAction;

  useEffect(() => {
    if (!sessionId) return;

    const state = { cancelled: false };
    transportRef.current = "ws";
    initReceivedRef.current = false;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const qs = token ? `?token=${encodeURIComponent(token)}` : "";
    const ws = new WebSocket(`${protocol}//${host}/ws/sparring/${sessionId}${qs}`);
    socketRef.current = ws;

    const fallbackToHttp = async () => {
      if (state.cancelled || initReceivedRef.current || transportRef.current === "http") return;
      transportRef.current = "http";
      const ok = await sendHttpRef.current({ type: "init" });
      if (!ok) {
        setError("Connection to sparring engine failed.");
      }
    };

    ws.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as Parameters<typeof applyServerEvent>[0];
        applyEventRef.current(data);
      } catch {
        setHintLoading(false);
        setError("Failed to parse server message.");
      }
    };

    ws.onerror = () => {
      void fallbackToHttp();
    };

    ws.onclose = () => {
      if (!state.cancelled && !initReceivedRef.current) {
        void fallbackToHttp();
      }
    };

    return () => {
      state.cancelled = true;
      ws.close();
    };
  }, [sessionId, token, playerColor]);

  const highlightHintMove = (san: string) => {
    try {
      const copy = new Chess(gameRef.current.fen());
      const res = copy.move(san);
      setHintSquare(res.to);
      setHintArrow({ from: res.from, to: res.to, color: "rgba(16, 185, 129, 0.9)" });
    } catch {
      setHintSquare(null);
      setHintArrow(null);
    }
  };

  const isPlayerTurn =
    (turn === "white" && playerColor === "white") ||
    (turn === "black" && playerColor === "black");

  const isViewingLive = viewPly === moves.length;
  const activePoint = timeline[viewPly] ?? timeline[timeline.length - 1] ?? {
    fen: DEFAULT_FEN,
    lastMove: null,
  };

  const dispatchMessage = (payload: {
    type: string;
    san?: string;
    text?: string;
    tier?: number;
    current_ply_tier?: number;
  }) => {
    if (transportRef.current === "http") {
      void sendHttpAction(payload);
    } else {
      const wsPayload = {
        type: payload.type,
        ...(payload.san !== undefined ? { san: payload.san } : {}),
        ...(payload.text !== undefined ? { text: payload.text } : {}),
        ...(payload.tier !== undefined ? { tier: payload.tier } : {}),
      };
      socketRef.current?.send(JSON.stringify(wsPayload));
    }
  };

  const commitMove = (movePayload: MovePayload) => {
    if (isGameOver || !isPlayerTurn || !isViewingLive || clock.checkFlag()) return;

    try {
      const moveInput: { from: string; to: string; promotion?: string } = {
        from: movePayload.from,
        to: movePayload.to,
      };
      if (movePayload.promotion) {
        moveInput.promotion = movePayload.promotion;
      }
      const res = gameRef.current.move(moveInput);
      const newFen = gameRef.current.fen();

      updateTurn(gameRef.current.turn() === "w" ? "white" : "black");
      setMoves((prev) => {
        const next = [...prev, res.san];
        setViewPly(next.length);
        return next;
      });
      setTimeline((prev) => [...prev, { fen: newFen, lastMove: { from: res.from, to: res.to } }]);
      setCurrentTier(0);
      setHintSquare(null);
      setHintArrow(null);

      dispatchMessage({
        type: "move",
        san: res.san,
      });
    } catch {
      setError("Illegal move attempted.");
    }
  };

  const playerColorCode: "w" | "b" = playerColor === "black" ? "b" : "w";
  const premovesAllowed = preferences.enablePremoves && !isGameOver && !clock.flagged && isViewingLive && !isPlayerTurn;

  useEffect(() => {
    if (!premovesAllowed && !isPlayerTurn) setPremove(null);
  }, [premovesAllowed, isPlayerTurn]);

  // Premoves were already chosen deliberately, so they skip move confirmation.
  const commitMoveRef = useRef(commitMove);
  commitMoveRef.current = commitMove;

  useEffect(() => {
    if (!premove || !isPlayerTurn || isGameOver || !isViewingLive) return;
    const queued = premove;
    setPremove(null);
    const san = resolvePremove(gameRef.current.fen(), queued);
    if (!san) {
      setNotice("Premove cancelled: it is no longer legal.");
      return;
    }
    setNotice(null);
    commitMoveRef.current({
      from: queued.from,
      to: queued.to,
      san,
      ...(san.includes("=") ? { promotion: queued.promotion ?? "q" } : {}),
    });
  }, [premove, isPlayerTurn, isGameOver, isViewingLive]);

  const handleBoardMove = (movePayload: MovePayload) => {
    if (isGameOver || !isPlayerTurn || !isViewingLive || clock.checkFlag()) return;
    if (!preferences.confirmMoves) {
      commitMove(movePayload);
      return;
    }
    try {
      const preview = new Chess(gameRef.current.fen());
      const res = preview.move({
        from: movePayload.from,
        to: movePayload.to,
        ...(movePayload.promotion ? { promotion: movePayload.promotion } : {}),
      });
      setPendingMove({
        payload: movePayload,
        san: res.san,
        fen: preview.fen(),
        lastMove: { from: res.from, to: res.to },
      });
    } catch {
      setError("Illegal move attempted.");
    }
  };

  useEffect(() => {
    if (isGameOver) setPendingMove(null);
  }, [isGameOver]);

  const confirmPendingMove = () => {
    if (!pendingMove) return;
    const { payload } = pendingMove;
    setPendingMove(null);
    commitMove(payload);
  };

  const cancelPendingMove = () => {
    setPendingMove(null);
  };

  const handleRequestHint = () => {
    if (isGameOver || currentTier >= 4) return;
    setError(null);
    setHintLoading(true);
    dispatchMessage({
      type: "hint_request",
      current_ply_tier: currentTier,
    });
  };

  const DRAW_RETRY_PLIES = 10;
  const playerMovesMade = moves.filter((_, idx) =>
    playerColor === "black" ? idx % 2 === 1 : idx % 2 === 0
  ).length;
  const canTakeBack =
    !isGameOver && isPlayerTurn && isViewingLive && playerMovesMade > 0 && pendingAction === null;
  const drawCooldown =
    drawDeclinedAtPly !== null && moves.length - drawDeclinedAtPly < DRAW_RETRY_PLIES;
  const canOfferDraw =
    !isGameOver && isPlayerTurn && isViewingLive && !drawCooldown && pendingAction === null;

  const handleTakeback = () => {
    if (!canTakeBack) return;
    setPremove(null);
    setPendingMove(null);
    setPendingAction("takeback");
    dispatchMessage({ type: "takeback" });
  };

  const handleOfferDraw = () => {
    if (!canOfferDraw) return;
    setPendingAction("draw_offer");
    dispatchMessage({ type: "draw_offer" });
  };

  const [rematchLoading, setRematchLoading] = useState<boolean>(false);
  const handleRematch = async (swapColors: boolean) => {
    if (!sessionId || rematchLoading) return;
    setRematchLoading(true);
    try {
      const res = await api.POST("/api/sparring/sessions/{session_id}/rematch", {
        params: { path: { session_id: sessionId } },
        body: { swap_colors: swapColors },
      });
      if (res.data?.session_id) {
        void navigate(`/sparring/${res.data.session_id}`);
      } else {
        setError("Could not start a rematch.");
      }
    } catch {
      setError("Could not start a rematch.");
    } finally {
      setRematchLoading(false);
    }
  };

  const handleResign = () => {
    if (isGameOver) return;
    dispatchMessage({
      type: "resign",
    });
  };

  const handleSendPrompt = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || isGameOver) return;

    const trimmed = promptInput.trim();
    dispatchMessage({
      type: "prompt",
      text: trimmed,
    });
    setActivePrompt(trimmed);
    setPromptInput("");
  };

  const handleToggleSound = () => {
    setPreference("soundEnabled", !soundEnabled);
  };

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useBoardHotkeys({
    onPrevious: () => {
      setViewPly((p) => Math.max(0, p - 1));
    },
    onNext: () => {
      setViewPly((p) => Math.min(moves.length, p + 1));
    },
    onFirst: () => {
      setViewPly(0);
    },
    onLast: () => {
      setViewPly(moves.length);
    },
    onFlip: () => {
      setBoardOrientation((o) => (o === "white" ? "black" : "white"));
    },
    onCancel: () => {
      setPremove(null);
      setPendingMove(null);
    },
    onConfirm: () => {
      confirmPendingMove();
    },
    onHint: () => {
      if (isPlayerTurn && !hintLoading) handleRequestHint();
    },
    onHelp: () => {
      setShortcutsOpen((open) => !open);
    },
  });

  const modeLabel = sessionData?.mode
    ? sessionData.mode
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "Freeform";

  const topSide: "white" | "black" = boardOrientation === "white" ? "black" : "white";
  const bottomSide: "white" | "black" = boardOrientation;
  const sideLabel = (side: "white" | "black") =>
    `${side === "white" ? "White" : "Black"}: ${side === playerColor ? "You" : "Director Engine"}`;
  const displayedFen = pendingMove ? pendingMove.fen : activePoint.fen;

  return (
    <div className="min-h-screen bg-[#09090b] sparring-session-page">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* ── Session Header ───────────────────────────────────────────────── */}
        <header
          className="
            flex flex-wrap items-center justify-between gap-3 min-h-[48px]
            bg-[#0c0f15]/80 backdrop-blur-sm
            rounded-2xl border border-white/[0.05]
            px-5 py-2.5 mb-6
            session-header
          "
        >
          <div className="flex items-center gap-3 session-meta">
            <h1 className="text-sm font-bold tracking-tight text-slate-100">
              Sparring Session
            </h1>

            <div className="w-px h-4 bg-white/[0.07]" />

            <div className="flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-amber-500" />
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/25">
                {modeLabel}
              </span>
            </div>

            <div className="w-px h-4 bg-white/[0.07]" />

            {!isGameOver ? (
              isPlayerTurn ? (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Your Turn
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400/80">
                  <span className="w-2 h-2 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                  Thinking…
                </span>
              )
            ) : (
              <span className="text-[11px] font-medium text-white/40 uppercase tracking-widest">
                Game Over
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {sessionData?.opening_name && (
              <span className="text-[11px] text-slate-400 bg-white/[0.03] px-2.5 py-1 rounded-full border border-white/[0.06]">
                {sessionData.opening_eco ? `${sessionData.opening_eco}: ` : ""}
                {sessionData.opening_name}
              </span>
            )}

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
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-semibold"
              >
                vs <strong>{sessionData.scouted_username}</strong>
              </div>
            )}

            <select
              aria-label="Board theme"
              value={boardTheme}
              onChange={(e) => {
                setPreference("boardTheme", e.target.value as BoardTheme);
              }}
              className="bg-[#161b27] border border-white/[0.08] text-[11px] text-slate-300 rounded-lg px-2 py-1 focus:outline-none"
            >
              <option value="walnut">Walnut</option>
              <option value="tournament">Tournament</option>
              <option value="obsidian">Obsidian</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setBoardOrientation((o) => (o === "white" ? "black" : "white"));
              }}
              className="p-1.5 rounded-lg border border-white/[0.08] text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] transition"
              title="Flip Board"
              aria-label="Flip Board"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShortcutsOpen(true);
              }}
              className="p-1.5 rounded-lg border border-white/[0.08] text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] transition"
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className="p-1.5 rounded-lg border border-white/[0.08] text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] transition"
              title={soundEnabled ? "Mute Sound" : "Enable Sound"}
              aria-label={soundEnabled ? "Mute Sound" : "Enable Sound"}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* ── Error banner ─────────────────────────────────────────────────── */}
        {error && (
          <FadeIn>
            <div
              role="alert"
              className="flex items-center justify-between gap-3 px-4 py-2.5 mb-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs error-message"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                }}
                className="shrink-0 p-0.5 rounded-md hover:bg-amber-500/15 text-amber-400/60 hover:text-amber-300 transition"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </FadeIn>
        )}

        {/* ── Game Over Banner ─────────────────────────────────────────────── */}
        {isGameOver && (
          <ScalePop>
            <div
              role="status"
              data-testid="game-over-banner"
              className="relative overflow-hidden mb-6 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-[#110a00] via-[#0c0f15] to-[#09090b] p-6 game-over-banner"
            >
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

                <div className="flex flex-wrap items-center gap-3 game-over-actions">
                  {savedGameId && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigate(`/games/${savedGameId}`);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10 active:scale-[0.98] transition-all"
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      Review game
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={rematchLoading}
                    onClick={() => {
                      void handleRematch(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#09090b] shadow-lg shadow-amber-500/20 disabled:opacity-50 transition-all"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Rematch
                  </button>
                  <button
                    type="button"
                    disabled={rematchLoading}
                    onClick={() => {
                      void handleRematch(true);
                    }}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-amber-500/30 text-amber-300 hover:bg-amber-500/10 active:scale-[0.98] disabled:opacity-50 transition-all"
                  >
                    Swap colours
                  </button>
                  <button
                    type="button"
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] active:scale-[0.98] text-white/70 hover:text-white/90 transition-all btn-primary"
                    onClick={() => {
                      void navigate("/sparring");
                    }}
                  >
                    New Session
                  </button>
                  <button
                    type="button"
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] active:scale-[0.98] text-white/60 hover:text-white/90 transition-all btn-secondary"
                    onClick={() => {
                      void navigate("/");
                    }}
                  >
                    Dashboard
                  </button>
                </div>
              </div>
            </div>
          </ScalePop>
        )}

        {/* ── Main Grid ────────────────────────────────────────────────────── */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start game-container">
          {/* ── Board Column ───────────────────────────────────────────────── */}
          <div className="lg:col-span-7 flex flex-col items-center space-y-3">
            <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
              <span>
                {sideLabel(topSide)}
              </span>
              <div className="flex items-center gap-3 ml-auto">
                {preferences.showMaterial && (
                  <span data-testid="material-balance">
                    <CapturedPieces fen={displayedFen} side={topSide} />
                  </span>
                )}
                {clock.state && (
                  <ChessClock
                    side={topSide}
                    remainingMs={timeLeft(clock.state, topSide, clock.now)}
                    running={clock.state.running === topSide}
                  />
                )}
              </div>
            </div>

            <div className="w-full max-w-[540px] rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/20 shadow-[0_0_60px_rgba(180,100,20,0.08)] board-wrapper">
              <Chessboard
                fen={displayedFen}
                orientation={boardOrientation}
                disabled={isGameOver || clock.flagged || !isPlayerTurn || !isViewingLive || Boolean(pendingMove)}
                {...boardProps}
                lastMove={pendingMove ? pendingMove.lastMove : lastMoveHighlight(activePoint.lastMove)}
                hintSquare={hintSquare}
                hintArrow={hintArrow}
                premoveColor={premovesAllowed ? playerColorCode : null}
                premove={premove}
                onPremove={(pm) => {
                  setNotice(null);
                  setPremove(pm);
                }}
                onCancelPremove={() => {
                  setPremove(null);
                }}
                onMove={handleBoardMove}
              />
            </div>

            <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
              <span>{sideLabel(bottomSide)}</span>
              <div className="flex items-center gap-3 ml-auto">
                {preferences.showMaterial && <CapturedPieces fen={displayedFen} side={bottomSide} />}
                {clock.state && (
                  <ChessClock
                    side={bottomSide}
                    remainingMs={timeLeft(clock.state, bottomSide, clock.now)}
                    running={clock.state.running === bottomSide}
                  />
                )}
              </div>
            </div>

            {pendingMove && (
              <div
                data-testid="confirm-move-bar"
                className="w-full max-w-[540px] flex items-center justify-between gap-3 text-xs bg-amber-500/10 border border-amber-500/25 px-4 py-2.5 rounded-xl"
              >
                <span className="text-amber-200">
                  Play <strong className="font-mono">{pendingMove.san}</strong>?
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={confirmPendingMove}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#09090b] font-bold"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={cancelPendingMove}
                    className="px-3 py-1.5 rounded-lg border border-white/[0.1] text-slate-300 hover:bg-white/[0.05]"
                  >
                    Take back
                  </button>
                </span>
              </div>
            )}

            {premove && (
              <div
                data-testid="premove-banner"
                className="flex items-center gap-3 text-xs text-sky-300 bg-sky-500/10 border border-sky-500/20 px-4 py-2 rounded-xl"
              >
                <span>
                  Premove queued: {premove.from}→{premove.to}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPremove(null);
                  }}
                  className="font-bold underline hover:text-sky-200"
                >
                  Cancel
                </button>
              </div>
            )}

            {notice && !premove && (
              <div role="status" className="text-[11px] text-slate-400">
                {notice}
              </div>
            )}

            {!isViewingLive && (
              <div className="flex items-center gap-3 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 px-4 py-2 rounded-xl">
                <span>
                  Reviewing ply {viewPly} of {moves.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setViewPly(moves.length);
                  }}
                  className="font-bold underline hover:text-amber-200"
                >
                  Jump to Live
                </button>
              </div>
            )}
          </div>

          {/* ── Sidebar ────────────────────────────────────────────────────── */}
          <aside className="lg:col-span-5 space-y-4 game-sidebar">
            {/* Controls row */}
            <div className="flex flex-wrap items-center gap-2.5 game-controls">
              <button
                type="button"
                data-testid="hint-button"
                disabled={isGameOver || currentTier >= 4 || hintLoading}
                onClick={handleRequestHint}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 active:scale-[0.98] text-[#09090b] shadow-lg shadow-amber-500/15 disabled:opacity-35 disabled:cursor-not-allowed transition-all btn-hint"
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>
                  {currentTier >= 4
                    ? `Max Hints Reached (${String(currentTier)}/4)`
                    : `Request Hint (${String(currentTier)}/4)`}
                </span>
              </button>

              <button
                type="button"
                disabled={!canTakeBack}
                onClick={handleTakeback}
                title={takebacksUsed > 0 ? `Takebacks used: ${String(takebacksUsed)}` : "Take back your last move"}
                className="inline-flex items-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] active:scale-[0.98] text-slate-300 disabled:opacity-35 disabled:cursor-not-allowed transition-all"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Take back</span>
              </button>

              <button
                type="button"
                disabled={!canOfferDraw}
                onClick={handleOfferDraw}
                title={drawCooldown ? "You can offer again in a few moves" : "Offer a draw"}
                className="inline-flex items-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] active:scale-[0.98] text-slate-300 disabled:opacity-35 disabled:cursor-not-allowed transition-all"
              >
                <Handshake className="w-3.5 h-3.5" />
                <span>{pendingAction === "draw_offer" ? "Offering…" : "Draw"}</span>
              </button>

              <button
                type="button"
                disabled={isGameOver}
                onClick={handleResign}
                className="inline-flex items-center gap-1.5 py-2.5 px-3.5 rounded-xl text-xs font-semibold border border-red-500/25 bg-red-500/[0.07] hover:bg-red-500/15 hover:border-red-500/40 active:scale-[0.98] text-red-400 disabled:opacity-35 disabled:cursor-not-allowed transition-all btn-danger"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Resign</span>
              </button>
            </div>

            {/* Progressive Hints */}
            <HintDrawer
              hints={hintsHistory}
              currentTier={currentTier}
              loading={hintLoading}
              onRequestHint={handleRequestHint}
              isPlayerTurn={isPlayerTurn && !isGameOver}
              onSelectMoveSquare={(san) => {
                highlightHintMove(san);
              }}
            />

            {/* Mid-Game Prompting */}
            {midGamePromptingEnabled && !isGameOver && (
              <section
                aria-label="Mid-Game Prompting"
                className="bg-[#0f1117] border border-white/[0.06] rounded-2xl p-5 space-y-3 mid-game-prompt-section"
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
                    Active Steering:{" "}
                    <em className="text-amber-200/80">"{activePrompt}"</em>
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
                    placeholder="e.g. Steer toward queenside attack…"
                    aria-label="Mid-game prompt input"
                    className="flex-1 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2 text-xs text-white/80 placeholder-white/20 focus:border-amber-500/50 focus:outline-none focus:bg-white/[0.06] transition"
                  />
                  <button
                    type="submit"
                    disabled={!promptInput.trim()}
                    className="shrink-0 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-[#09090b] font-bold text-xs shadow-md shadow-amber-500/15 disabled:opacity-35 disabled:cursor-not-allowed transition-all"
                  >
                    Send Prompt
                  </button>
                </form>
              </section>
            )}

            <GameExportMenu
              moves={moves}
              startFen={timeline[0]?.fen ?? DEFAULT_FEN}
              currentFen={displayedFen}
              result={result}
              headers={{
                Event: "ChessBud sparring",
                White: playerColor === "white" ? "You" : "Director Engine",
                Black: playerColor === "black" ? "You" : "Director Engine",
                ECO: sessionData?.opening_eco ?? null,
                Opening: sessionData?.opening_name ?? null,
              }}
              filenameParts={["sparring", playerColor, "vs", "engine"]}
            />

            {/* Move History with ply stepping */}
            <div className="h-[270px]">
              <MoveHistory
                moves={moves}
                currentPly={viewPly}
                onSelectPly={(ply) => {
                  setViewPly(ply);
                }}
                onFlipBoard={() => {
                  setBoardOrientation((o) => (o === "white" ? "black" : "white"));
                }}
                pgnText={gameRef.current.pgn()}
              />
            </div>
          </aside>
        </main>
      </div>
      <ShortcutsHelp
        isOpen={shortcutsOpen}
        onClose={() => {
          setShortcutsOpen(false);
        }}
        available={["onPrevious", "onNext", "onFirst", "onLast", "onFlip", "onHint", "onConfirm", "onCancel", "onHelp"]}
      />
    </div>
  );
}
