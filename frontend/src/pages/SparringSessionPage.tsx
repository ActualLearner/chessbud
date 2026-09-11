import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";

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
        } else if (data.type === "hint" && typeof data.tier === "number" && data.text) {
          setCurrentTier(data.tier);
          const newHint: HintItem = {
            tier: data.tier,
            text: data.text,
            ...(data.move ? { move: data.move } : {}),
            ...(data.justification ? { justification: data.justification } : {}),
          };
          setHintsHistory((prev) => [...prev, newHint]);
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

    // Check if it is currently player's turn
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
    <div className="sparring-session-page">
      <header className="session-header">
        <h1>Sparring Session</h1>
        <div className="session-meta">
          <span>
            Mode: <strong>{sessionData?.mode ?? "Freeform"}</strong>
          </span>
          <span>
            Playing as: <strong>{playerColor}</strong>
          </span>
          {sessionData?.focus_area && (
            <span>
              Focus: <strong>{sessionData.focus_area}</strong>
            </span>
          )}
          <span>
            Turn: <strong>{turn}</strong>
          </span>
        </div>
        {sessionData?.mode === "opponent_informed" && sessionData.scouted_username && (
          <div
            role="status"
            data-testid="opponent-informed-banner"
            style={{
              marginTop: 8,
              padding: "6px 14px",
              background: "#fef3c7",
              borderRadius: 6,
              border: "1px solid #f59e0b",
              color: "#92400e",
              fontWeight: 600,
              fontSize: "0.9em",
            }}
          >
            🎯 Opponent-Informed — Playing as{" "}
            <strong>{sessionData.scouted_username}</strong>
          </div>
        )}
      </header>

      {error && (
        <div role="alert" className="error-message">
          {error}
        </div>
      )}

      {isGameOver && (
        <div role="status" className="game-over-banner" data-testid="game-over-banner">
          <h2>Game Over: {reason}</h2>
          <p>
            Result: <strong>{result}</strong>
          </p>
          <div className="game-over-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                void navigate("/sparring");
              }}
            >
              New Sparring Session
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void navigate("/");
              }}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      )}

      <main className="game-container">
        <div className="board-wrapper" style={{ width: 480, maxWidth: "100%" }}>
          <Chessboard
            position={fen}
            onPieceDrop={handlePieceDrop}
            boardOrientation={playerColor === "black" ? "black" : "white"}
          />
        </div>

        <aside className="game-sidebar">
          <div className="game-controls">
            <button
              type="button"
              className="btn-hint"
              data-testid="hint-button"
              disabled={isGameOver || currentTier >= 4}
              onClick={handleRequestHint}
            >
              {currentTier >= 4
                ? "Max Hints Reached (4/4)"
                : `Request Hint (${String(currentTier)}/4)`}
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={isGameOver}
              onClick={handleResign}
            >
              Resign
            </button>
          </div>

          <section className="hints-section" aria-label="Progressive Hints">
            <h3>Coaching Hints ({currentTier}/4)</h3>
            {hintsHistory.length === 0 ? (
              <p className="no-hints">
                No hints requested yet this game. Need guidance? Click Request Hint.
              </p>
            ) : (
              <div className="hints-list" data-testid="hints-list">
                {hintsHistory.map((hint, idx) => (
                  <div
                    key={idx}
                    className={`hint-card hint-tier-${String(hint.tier)}`}
                    data-testid={`hint-tier-${String(hint.tier)}`}
                  >
                    <div className="hint-header">
                      <span className="hint-tier-badge">Tier {hint.tier}</span>
                      {hint.tier === 1 && <span className="hint-type">Principle</span>}
                      {hint.tier === 2 && <span className="hint-type">Nudge</span>}
                      {hint.tier === 3 && <span className="hint-type">Situation</span>}
                      {hint.tier === 4 && <span className="hint-type">Best Move</span>}
                    </div>
                    <p className="hint-text">{hint.text}</p>
                    {hint.move && (
                      <p className="hint-move">
                        <strong>Move:</strong> <code>{hint.move}</code>
                      </p>
                    )}
                    {hint.justification && (
                      <p className="hint-justification">{hint.justification}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {midGamePromptingEnabled && !isGameOver && (
            <section className="mid-game-prompt-section" aria-label="Mid-Game Prompting">
              <h3>Mid-Game Prompting</h3>
              <p className="prompt-hint">Redirect the Director's move bias in real time.</p>
              {activePrompt && (
                <div className="active-prompt-badge">
                  Active Steering: <em>"{activePrompt}"</em>
                </div>
              )}
              <form
                onSubmit={(e) => {
                  handleSendPrompt(e);
                }}
                className="mid-game-prompt-form"
              >
                <input
                  type="text"
                  value={promptInput}
                  onChange={(e) => {
                    setPromptInput(e.target.value);
                  }}
                  placeholder="e.g. Steer toward queenside attack..."
                  aria-label="Mid-game prompt input"
                />
                <button type="submit" disabled={!promptInput.trim()}>
                  Send Prompt
                </button>
              </form>
            </section>
          )}

          <div className="move-history">
            <h3>Move History</h3>
            {moves.length === 0 ? (
              <p className="no-moves">No moves played yet.</p>
            ) : (
              <ol className="moves-list">
                {moves.map((san, idx) => (
                  <li key={idx} className="move-entry">
                    {san}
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
