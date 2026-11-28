import { useMemo } from "react";
import { capturedFromFen } from "../chess";
import { Piece } from "./Chessboard/Piece";

interface CapturedPiecesProps {
  fen: string;
  /** Whose captures to show: the pieces this side has taken. */
  side: "white" | "black";
  className?: string;
}

/** Row of pieces captured by one side, with the material lead if any. */
export function CapturedPieces({ fen, side, className = "" }: CapturedPiecesProps) {
  const summary = useMemo(() => capturedFromFen(fen), [fen]);
  const taken = side === "white" ? summary.byWhite : summary.byBlack;
  const lead = side === "white" ? summary.diff : -summary.diff;

  return (
    <div
      data-testid={`captured-by-${side}`}
      aria-label={`Captured by ${side}`}
      className={`flex items-center gap-1 min-h-[18px] ${className}`}
    >
      <span className="flex -space-x-1.5">
        {taken.map((type, idx) => (
          <Piece
            key={`${type}-${String(idx)}`}
            // Captured pieces belong to the other side.
            piece={side === "white" ? type : type.toUpperCase()}
            className="w-4 h-4 opacity-90"
          />
        ))}
      </span>
      {lead > 0 && <span className="text-[11px] font-mono text-slate-400 ml-1">+{lead}</span>}
    </div>
  );
}
