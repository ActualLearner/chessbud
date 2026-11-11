import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Chess, DEFAULT_FEN, FILES, RANKS, premoveTargets, type Premove, type Square } from '../../chess';
import { Piece } from './Piece';
import { soundManager } from '../../utils/sound';

export interface MovePayload {
  from: string;
  to: string;
  promotion?: string | undefined;
  san?: string | undefined;
}

export interface BoardArrow {
  from: Square;
  to: Square;
  color?: string;
}

export type BoardTheme = 'walnut' | 'tournament' | 'obsidian';

interface ChessboardProps {
  fen: string;
  orientation?: 'white' | 'black';
  disabled?: boolean;
  lastMove?: { from: string; to: string } | null;
  hintSquare?: string | null;
  hintArrow?: BoardArrow | null;
  onMove: (move: MovePayload) => void;
  theme?: BoardTheme;
  allowArrows?: boolean;
  /** Show file/rank labels on the edge squares. */
  showCoordinates?: boolean;
  /** Show dots/rings on the squares the selected piece can move to. */
  showLegalMoves?: boolean;
  /** 'q' promotes straight to a queen instead of opening the picker. */
  autoPromotion?: 'ask' | 'q';
  /** Which input methods are allowed for moving pieces. */
  moveInput?: 'both' | 'click' | 'drag';
  /**
   * When set, the board accepts premoves for this side while it is disabled
   * because the opponent is to move.
   */
  premoveColor?: 'w' | 'b' | null;
  /** The currently queued premove, highlighted on the board. */
  premove?: Premove | null;
  onPremove?: (premove: Premove) => void;
  onCancelPremove?: () => void;
}

const THEME_PALETTES: Record<BoardTheme, { light: string; dark: string; lightText: string; darkText: string }> = {
  walnut: {
    light: '#f0d9b5',
    dark: '#4a3525',
    lightText: '#7c583c',
    darkText: '#e6ccb2',
  },
  tournament: {
    light: '#e2e8f0',
    dark: '#475569',
    lightText: '#64748b',
    darkText: '#cbd5e1',
  },
  obsidian: {
    light: '#334155',
    dark: '#161b27',
    lightText: '#94a3b8',
    darkText: '#64748b',
  },
};

function squareCenterPercent(sq: Square, orientation: 'white' | 'black'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  const col = orientation === 'white' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'white' ? 7 - rankIdx : rankIdx;
  return {
    x: col * 12.5 + 6.25,
    y: row * 12.5 + 6.25,
  };
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  orientation = 'white',
  disabled = false,
  lastMove = null,
  hintSquare = null,
  hintArrow = null,
  onMove,
  theme = 'walnut',
  allowArrows = true,
  showCoordinates = true,
  showLegalMoves = true,
  autoPromotion = 'ask',
  moveInput = 'both',
  premoveColor = null,
  premove = null,
  onPremove,
  onCancelPremove,
}) => {
  const clickEnabled = moveInput !== 'drag';
  const dragEnabled = moveInput !== 'click';
  const safeFen = fen === 'start' || !fen ? DEFAULT_FEN : fen;
  const chess = useMemo(() => new Chess(safeFen), [safeFen]);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<{ to: Square; captured?: boolean; promotion?: boolean }[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [markedSquares, setMarkedSquares] = useState<Set<Square>>(new Set());
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [arrowStart, setArrowStart] = useState<Square | null>(null);
  const [premoveFrom, setPremoveFrom] = useState<Square | null>(null);
  const [premoveSquares, setPremoveSquares] = useState<Square[]>([]);

  const premoveActive = disabled && Boolean(premoveColor) && Boolean(onPremove);

  const clearPremoveSelection = useCallback(() => {
    setPremoveFrom(null);
    setPremoveSquares([]);
  }, []);

  const selectPremovePiece = useCallback(
    (square: Square) => {
      if (!premoveColor) return;
      setPremoveFrom(square);
      setPremoveSquares(premoveTargets(safeFen, square, premoveColor));
    },
    [premoveColor, safeFen]
  );

  const handlePremoveClick = (square: Square) => {
    if (!premoveColor || !onPremove) return;
    const piece = chess.get(square);
    if (premoveFrom) {
      if (premoveFrom === square) {
        clearPremoveSelection();
        return;
      }
      if (premoveSquares.includes(square)) {
        onPremove({ from: premoveFrom, to: square });
        clearPremoveSelection();
        return;
      }
      if (piece && piece.color === premoveColor) {
        selectPremovePiece(square);
        return;
      }
      clearPremoveSelection();
      return;
    }
    if (piece && piece.color === premoveColor) {
      selectPremovePiece(square);
      return;
    }
    if (premove) onCancelPremove?.();
  };

  useEffect(() => {
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromotion(null);
    setMarkedSquares(new Set());
    setUserArrows([]);
    setPremoveFrom(null);
    setPremoveSquares([]);
  }, [safeFen]);

  const kingInCheckSquare = useMemo<Square | null>(() => {
    if (!chess.inCheck()) return null;
    return chess.kingSquare(chess.turn());
  }, [chess]);

  const displayRanks = useMemo(
    () => (orientation === 'white' ? [...RANKS].reverse() : [...RANKS]),
    [orientation]
  );
  const displayFiles = useMemo(
    () => (orientation === 'white' ? [...FILES] : [...FILES].reverse()),
    [orientation]
  );

  const selectPiece = useCallback(
    (square: Square) => {
      setSelectedSquare(square);
      try {
        const moves = chess.moves({ square, verbose: true });
        setLegalMoves(
          moves.map((m) => ({
            to: m.to,
            captured: Boolean(m.captured),
            promotion: Boolean(m.promotion),
          }))
        );
      } catch {
        setLegalMoves([]);
      }
    },
    [chess]
  );

  const executeMove = useCallback(
    (from: Square, to: Square, isPromotion?: boolean, promoPiece?: string) => {
      const piece = chess.get(from);
      const isPawnPromotion =
        piece?.type === 'p' &&
        ((piece.color === 'w' && to.endsWith('8')) || (piece.color === 'b' && to.endsWith('1')));

      let promotion = promoPiece;
      if ((isPromotion || isPawnPromotion) && !promotion) {
        if (autoPromotion !== 'q') {
          setPendingPromotion({ from, to });
          return;
        }
        promotion = 'q';
      }

      try {
        const copy = new Chess(safeFen);
        const moveObj: { from: string; to: string; promotion?: string } = { from, to };
        if (promotion) {
          moveObj.promotion = promotion;
        }
        const res = copy.move(moveObj);

        if (res.captured) {
          soundManager.playCapture();
        } else {
          soundManager.playMove();
        }
        if (copy.inCheck()) {
          soundManager.playCheck();
        }

        const payload: MovePayload = {
          from,
          to,
          san: res.san,
        };
        if (promotion) {
          payload.promotion = promotion;
        }
        onMove(payload);
      } catch (err) {
        console.error('Invalid move attempt:', err);
      }

      setSelectedSquare(null);
      setLegalMoves([]);
      setPendingPromotion(null);
    },
    [chess, safeFen, onMove, autoPromotion]
  );

  const handleSquareClick = (square: Square) => {
    if (pendingPromotion || !clickEnabled) return;
    if (disabled) {
      if (premoveActive) handlePremoveClick(square);
      return;
    }

    // Clear right-click annotations on left click
    if (markedSquares.size > 0 || userArrows.length > 0) {
      setMarkedSquares(new Set());
      setUserArrows([]);
    }

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      const clickedPiece = chess.get(square);
      if (clickedPiece && clickedPiece.color === chess.turn()) {
        selectPiece(square);
        return;
      }

      const isLegal = legalMoves.find((m) => m.to === square);
      if (isLegal) {
        executeMove(selectedSquare, square, isLegal.promotion);
        return;
      }

      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    const piece = chess.get(square);
    if (piece && piece.color === chess.turn()) {
      selectPiece(square);
    }
  };

  const handleDragStart = (e: React.DragEvent, square: Square) => {
    if (premoveActive && dragEnabled && !pendingPromotion) {
      const own = chess.get(square);
      if (!own || own.color !== premoveColor) {
        e.preventDefault();
        return;
      }
      selectPremovePiece(square);
      e.dataTransfer.setData('text/plain', square);
      e.dataTransfer.effectAllowed = 'move';
      return;
    }
    if (disabled || pendingPromotion || !dragEnabled) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(square);
    if (!piece || piece.color !== chess.turn()) {
      e.preventDefault();
      return;
    }
    selectPiece(square);
    e.dataTransfer.setData('text/plain', square);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetSquare: Square) => {
    e.preventDefault();
    const rawSource = e.dataTransfer.getData('text/plain');
    if (!rawSource) return;
    const sourceSquare = rawSource as Square;

    if (premoveActive) {
      const targets = premoveColor ? premoveTargets(safeFen, sourceSquare, premoveColor) : [];
      if (targets.includes(targetSquare)) {
        onPremove?.({ from: sourceSquare, to: targetSquare });
      }
      clearPremoveSelection();
      return;
    }

    const movesFromSource = chess.moves({ square: sourceSquare, verbose: true });
    const match = movesFromSource.find((m) => m.to === targetSquare);
    if (match) {
      executeMove(sourceSquare, targetSquare, Boolean(match.promotion));
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  const handleRightMouseDown = (e: React.MouseEvent, square: Square) => {
    if (!allowArrows || e.button !== 2) return;
    setArrowStart(square);
  };

  const handleRightMouseUp = (e: React.MouseEvent, square: Square) => {
    if (!allowArrows || e.button !== 2 || !arrowStart) return;
    if (arrowStart === square) {
      setMarkedSquares((prev) => {
        const next = new Set(prev);
        if (next.has(square)) next.delete(square);
        else next.add(square);
        return next;
      });
    } else {
      setUserArrows((prev) => {
        const exists = prev.some((a) => a.from === arrowStart && a.to === square);
        if (exists) {
          return prev.filter((a) => !(a.from === arrowStart && a.to === square));
        }
        return [...prev, { from: arrowStart, to: square, color: 'rgba(245, 158, 11, 0.8)' }];
      });
    }
    setArrowStart(null);
  };

  const palette = THEME_PALETTES[theme];
  const allArrows = hintArrow
    ? [...userArrows, { ...hintArrow, color: hintArrow.color ?? 'rgba(16, 185, 129, 0.88)' }]
    : userArrows;

  return (
    <div
      data-testid="chessboard-container"
      onContextMenu={(e) => {
        if (allowArrows) e.preventDefault();
      }}
      className="relative w-full max-w-[560px] aspect-square select-none rounded-xl overflow-hidden shadow-2xl border border-amber-900/30 bg-[#141822]"
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square: Square = `${file}${rank}`;
            const piece = chess.get(square);
            const isLight = (rIdx + fIdx) % 2 === 0;
            const isSelected = selectedSquare === square;
            const legalMove = showLegalMoves ? legalMoves.find((m) => m.to === square) : undefined;
            const isPremoveTarget = showLegalMoves && premoveSquares.includes(square);
            const isQueuedPremove = Boolean(premove && (premove.from === square || premove.to === square));
            const isPremoveSelected = premoveFrom === square;
            const isLastMove = lastMove && (lastMove.from === square || lastMove.to === square);
            const isKingInCheck = kingInCheckSquare === square;
            const isHint = hintSquare === square;
            const isMarked = markedSquares.has(square);

            const showFile = showCoordinates && rIdx === 7;
            const showRank = showCoordinates && fIdx === 0;

            let overlayColor: string | undefined;
            if (isKingInCheck) overlayColor = 'rgba(239, 68, 68, 0.72)';
            else if (isPremoveSelected) overlayColor = 'rgba(56, 189, 248, 0.5)';
            else if (isQueuedPremove) overlayColor = 'rgba(56, 189, 248, 0.38)';
            else if (isSelected) overlayColor = 'rgba(245, 158, 11, 0.48)';
            else if (isHint) overlayColor = 'rgba(16, 185, 129, 0.45)';
            else if (isMarked) overlayColor = 'rgba(244, 63, 94, 0.45)';
            else if (isLastMove) overlayColor = 'rgba(245, 158, 11, 0.28)';

            return (
              <div
                key={square}
                data-square={square}
                data-premove={isQueuedPremove ? 'true' : undefined}
                onClick={() => {
                  handleSquareClick(square);
                }}
                onMouseDown={(e) => {
                  handleRightMouseDown(e, square);
                }}
                onMouseUp={(e) => {
                  handleRightMouseUp(e, square);
                }}
                onDragOver={handleDragOver}
                onDrop={(e) => {
                  handleDrop(e, square);
                }}
                className="relative flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: isLight ? palette.light : palette.dark,
                  color: isLight ? palette.lightText : palette.darkText,
                }}
              >
                {overlayColor && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: overlayColor }}
                  />
                )}

                {showRank && (
                  <span className="absolute top-0.5 left-1 text-[10px] font-mono font-bold opacity-75 pointer-events-none z-10">
                    {rank}
                  </span>
                )}
                {showFile && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold opacity-75 pointer-events-none z-10">
                    {file}
                  </span>
                )}

                {legalMove && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                    {legalMove.captured || piece ? (
                      <div className="w-[84%] h-[84%] rounded-full border-[4px] border-black/25 box-border" />
                    ) : (
                      <div className="w-[28%] h-[28%] rounded-full bg-black/25 shadow-sm" />
                    )}
                  </div>
                )}

                {isPremoveTarget && !legalMove && (
                  <div
                    data-testid="premove-target"
                    className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                  >
                    <div className="w-[24%] h-[24%] rounded-full bg-sky-400/40" />
                  </div>
                )}

                {piece && (
                  <div
                    draggable={
                      dragEnabled &&
                      ((!disabled && piece.color === chess.turn()) ||
                        (premoveActive && piece.color === premoveColor))
                    }
                    onDragStart={(e) => {
                      handleDragStart(e, square);
                    }}
                    data-piece={`${piece.color}${piece.type}`}
                    className={`relative z-10 w-full h-full p-1 flex items-center justify-center transition-transform duration-75 ${
                      !disabled && piece.color === chess.turn()
                        ? 'hover:scale-105 active:scale-95 cursor-grab active:cursor-grabbing'
                        : ''
                    }`}
                  >
                    <Piece
                      piece={piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase()}
                      className="w-[86%] h-[86%] drop-shadow-md"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* SVG Arrow Overlay (User annotations + Hint Tier 4 best move) */}
      {allArrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-30"
        >
          <defs>
            <marker
              id="cb-arrowhead-amber"
              markerWidth="3.5"
              markerHeight="3.5"
              refX="2.3"
              refY="1.75"
              orient="auto"
            >
              <polygon points="0 0, 3.5 1.75, 0 3.5" fill="rgba(245, 158, 11, 0.85)" />
            </marker>
            <marker
              id="cb-arrowhead-emerald"
              markerWidth="3.5"
              markerHeight="3.5"
              refX="2.3"
              refY="1.75"
              orient="auto"
            >
              <polygon points="0 0, 3.5 1.75, 0 3.5" fill="rgba(16, 185, 129, 0.9)" />
            </marker>
          </defs>
          {allArrows.map((arrow, idx) => {
            const p1 = squareCenterPercent(arrow.from, orientation);
            const p2 = squareCenterPercent(arrow.to, orientation);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const endX = p2.x - (dx / len) * 2.2;
            const endY = p2.y - (dy / len) * 2.2;
            const isEmerald = arrow.color?.includes('16, 185, 129');
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${String(idx)}`}
                x1={p1.x}
                y1={p1.y}
                x2={endX}
                y2={endY}
                stroke={arrow.color ?? 'rgba(245, 158, 11, 0.8)'}
                strokeWidth="1.9"
                strokeLinecap="round"
                markerEnd={isEmerald ? 'url(#cb-arrowhead-emerald)' : 'url(#cb-arrowhead-amber)'}
              />
            );
          })}
        </svg>
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50"
          role="dialog"
          aria-label="Promote pawn"
        >
          <div className="bg-[#191f2c] p-4 rounded-xl border border-white/15 shadow-2xl text-center">
            <div className="text-xs font-semibold text-slate-200 mb-3 font-mono uppercase tracking-wider">
              Promote Pawn
            </div>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  aria-label={`Promote to ${promo}`}
                  onClick={() => {
                    executeMove(pendingPromotion.from, pendingPromotion.to, true, promo);
                  }}
                  className="w-14 h-14 bg-slate-800 hover:bg-slate-700 border border-white/10 hover:border-amber-500 rounded-lg p-2 transition-all hover:scale-105 flex items-center justify-center"
                >
                  <Piece
                    piece={chess.turn() === 'w' ? promo.toUpperCase() : promo}
                    className="w-full h-full"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
