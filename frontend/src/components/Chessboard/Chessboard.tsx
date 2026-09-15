import React, { useState, useMemo, useEffect } from 'react';
import { Chess, Square } from 'chess.js';
import { Piece } from './Piece';
import { soundManager } from '../../utils/sound';

export interface MovePayload {
  from: string;
  to: string;
  promotion?: string | undefined;
  san?: string | undefined;
}

interface ChessboardProps {
  fen: string;
  orientation?: 'white' | 'black';
  turn?: 'white' | 'black';
  disabled?: boolean;
  lastMove?: { from: string; to: string } | null;
  hintSquare?: string | null;
  onMove: (move: MovePayload) => void;
  theme?: 'tournament' | 'wood';
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  orientation = 'white',
  disabled = false,
  lastMove = null,
  hintSquare = null,
  onMove,
  theme = 'tournament',
}) => {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalMoves, setLegalMoves] = useState<{ to: Square; captured?: boolean; promotion?: boolean }[]>([]);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);

  // Clear selection if FEN changes
  useEffect(() => {
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromotion(null);
  }, [fen]);

  // Find king in check
  const kingInCheckSquare = useMemo<Square | null>(() => {
    if (!chess.inCheck()) return null;
    const currentTurn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r]?.[c];
        if (piece && piece.type === 'k' && piece.color === currentTurn) {
          return piece.square;
        }
      }
    }
    return null;
  }, [chess]);

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'];

  const displayRanks = orientation === 'white' ? [...ranks].reverse() : [...ranks];
  const displayFiles = orientation === 'white' ? [...files] : [...files].reverse();

  const handleSquareClick = (square: Square) => {
    if (disabled || pendingPromotion) return;

    // If a square was already selected
    if (selectedSquare) {
      // If clicked the same square, deselect
      if (selectedSquare === square) {
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      // Check if clicking another piece of the same color
      const clickedPiece = chess.get(square);
      if (clickedPiece && clickedPiece.color === chess.turn()) {
        selectPiece(square);
        return;
      }

      // Check if clicked square is a legal destination
      const isLegal = legalMoves.find((m) => m.to === square);
      if (isLegal) {
        executeMove(selectedSquare, square, isLegal.promotion);
        return;
      }

      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    // Select piece if it belongs to active turn
    const piece = chess.get(square);
    if (piece && piece.color === chess.turn()) {
      selectPiece(square);
    }
  };

  const selectPiece = (square: Square) => {
    setSelectedSquare(square);
    try {
      const moves = chess.moves({ square, verbose: true });
      setLegalMoves(
        moves.map((m) => ({
          to: m.to,
          captured: !!m.captured,
          promotion: !!m.promotion,
        }))
      );
    } catch {
      setLegalMoves([]);
    }
  };

  const executeMove = (from: Square, to: Square, isPromotion?: boolean, promoPiece?: string) => {
    // Check if move is promotion without choice
    const piece = chess.get(from);
    const isPawnPromotion =
      piece &&
      piece.type === 'p' &&
      ((piece.color === 'w' && to.endsWith('8')) || (piece.color === 'b' && to.endsWith('1')));

    if ((isPromotion || isPawnPromotion) && !promoPiece) {
      setPendingPromotion({ from, to });
      return;
    }

    try {
      // Test move locally
      const copy = new Chess(fen);
      const moveObj: { from: Square; to: Square; promotion?: string } = { from, to };
      if (promoPiece) {
        moveObj.promotion = promoPiece;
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
        if (promoPiece) {
          payload.promotion = promoPiece;
        }
        onMove(payload);
    } catch (err) {
      console.error('Invalid move attempt:', err);
    }

    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromotion(null);
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, square: Square) => {
    if (disabled || pendingPromotion) {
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
    const sourceSquare = e.dataTransfer.getData('text/plain');
    if (!sourceSquare) return;

    const isLegal = legalMoves.find((m) => m.to === targetSquare);
    if (isLegal) {
      executeMove(sourceSquare as Square, targetSquare, isLegal.promotion);
    } else {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  };

  const isLightSquare = (rIdx: number, fIdx: number) => {
    return (rIdx + fIdx) % 2 === 0;
  };

  const squareColors =
    theme === 'tournament'
      ? {
          light: 'bg-[#e2e8f0] text-[#64748b]',
          dark: 'bg-[#475569] text-[#cbd5e1]',
        }
      : {
          light: 'bg-[#f0d9b5] text-[#b58863]',
          dark: 'bg-[#b58863] text-[#f0d9b5]',
        };

  return (
    <div className="relative w-full max-w-[580px] aspect-square select-none rounded-lg overflow-hidden shadow-2xl border-2 border-border-strong bg-[#141822]">
      {/* 8x8 Grid */}
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}` as Square;
            const piece = chess.get(square);
            const isLight = isLightSquare(rIdx, fIdx);
            const isSelected = selectedSquare === square;
            const legalMove = legalMoves.find((m) => m.to === square);
            const isLastMove = lastMove && (lastMove.from === square || lastMove.to === square);
            const isKingInCheck = kingInCheckSquare === square;
            const isHint = hintSquare === square;

            // Show coordinates
            const showFile = rIdx === 7;
            const showRank = fIdx === 0;

            return (
              <div
                key={square}
                onClick={() => { handleSquareClick(square); }}
                onDragOver={handleDragOver}
                onDrop={(e) => { handleDrop(e, square); }}
                className={`relative flex items-center justify-center cursor-pointer transition-colors duration-100 ${
                  isLight ? squareColors.light : squareColors.dark
                }`}
                style={{
                  backgroundColor: isKingInCheck
                    ? 'rgba(239, 68, 68, 0.75)'
                    : isSelected
                    ? 'rgba(234, 179, 8, 0.4)'
                    : isLastMove
                    ? 'rgba(234, 179, 8, 0.28)'
                    : isHint
                    ? 'rgba(16, 185, 129, 0.45)'
                    : undefined,
                }}
              >
                {/* Coordinates */}
                {showRank && (
                  <span className="absolute top-0.5 left-1 text-[10px] font-mono font-bold opacity-60 pointer-events-none">
                    {rank}
                  </span>
                )}
                {showFile && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold opacity-60 pointer-events-none">
                    {file}
                  </span>
                )}

                {/* Legal Move Indicators */}
                {legalMove && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    {legalMove.captured || piece ? (
                      <div className="w-full h-full border-4 border-slate-900/30 rounded-none box-border" />
                    ) : (
                      <div className="w-3 h-3 rounded-full bg-slate-900/30 shadow-sm" />
                    )}
                  </div>
                )}

                {/* Piece representation */}
                {piece && (
                  <div
                    draggable={!disabled && piece.color === chess.turn()}
                    onDragStart={(e) => { handleDragStart(e, square); }}
                    className={`w-full h-full p-1 flex items-center justify-center transition-transform duration-75 ${
                      !disabled && piece.color === chess.turn() ? 'hover:scale-105 active:scale-95 cursor-grab active:cursor-grabbing' : ''
                    } z-0`}
                  >
                    <Piece
                      piece={piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase()}
                      className="w-[85%] h-[85%] drop-shadow-md"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pawn Promotion Overlay */}
      {pendingPromotion && (
        <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-[#191f2c] p-4 rounded-xl border border-border-strong shadow-2xl text-center">
            <div className="text-sm font-semibold text-slate-200 mb-3 font-mono">Promote Pawn</div>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => (
                <button
                  key={promo}
                  onClick={() => { executeMove(pendingPromotion.from, pendingPromotion.to, true, promo); }
                  }
                  className="w-14 h-14 bg-background-elevated hover:bg-background-hover border border-border hover:border-emerald-500 rounded-lg p-2 transition-all hover:scale-110 flex items-center justify-center"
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
