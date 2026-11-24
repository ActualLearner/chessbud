import { useMemo } from "react";
import { Chess, DEFAULT_FEN, FILES, RANKS, type Square } from "../chess";
import { Piece } from "./Chessboard/Piece";

interface MiniBoardProps {
  fen: string | null | undefined;
  orientation?: "white" | "black";
  className?: string;
  /** Accessible description of the position. */
  label?: string;
}

/** A small, static, non-interactive board for thumbnails and previews. */
export function MiniBoard({ fen, orientation = "white", className = "w-24 h-24", label }: MiniBoardProps) {
  const game = useMemo(() => {
    try {
      return new Chess(fen ?? DEFAULT_FEN);
    } catch {
      return new Chess(DEFAULT_FEN);
    }
  }, [fen]);

  const ranks = orientation === "white" ? [...RANKS].reverse() : [...RANKS];
  const files = orientation === "white" ? [...FILES] : [...FILES].reverse();

  return (
    <div
      role="img"
      aria-label={label ?? "Board position"}
      data-testid="mini-board"
      className={`grid grid-cols-8 grid-rows-8 rounded-md overflow-hidden border border-black/40 shrink-0 ${className}`}
    >
      {ranks.map((rank, r) =>
        files.map((file, f) => {
          const sq: Square = `${file}${rank}`;
          const piece = game.get(sq);
          const light = (r + f) % 2 === 0;
          return (
            <div
              key={sq}
              className="flex items-center justify-center"
              style={{ backgroundColor: light ? "#f0d9b5" : "#4a3525" }}
            >
              {piece && (
                <Piece
                  piece={piece.color === "w" ? piece.type.toUpperCase() : piece.type}
                  className="w-[90%] h-[90%]"
                />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
