import { useCallback } from "react";
import { usePreferences } from "../stores/preferences";
import type { BoardTheme } from "../components/Chessboard/Chessboard";

type LastMove = { from: string; to: string } | null;

export interface BoardPreferenceProps {
  theme: BoardTheme;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  autoPromotion: "ask" | "q";
  moveInput: "both" | "click" | "drag";
}

/**
 * Chessboard props derived from the player's saved preferences, plus a helper
 * that hides the last-move highlight when the player turned it off.
 *
 *   const { boardProps, lastMoveHighlight } = useBoardPreferences();
 *   <Chessboard {...boardProps} lastMove={lastMoveHighlight(frame.lastMove)} />
 */
export function useBoardPreferences(): {
  boardProps: BoardPreferenceProps;
  lastMoveHighlight: (lastMove: LastMove | undefined) => LastMove;
} {
  const prefs = usePreferences();
  const highlight = prefs.highlightLastMove;

  const lastMoveHighlight = useCallback(
    (lastMove: LastMove | undefined): LastMove => (highlight ? lastMove ?? null : null),
    [highlight]
  );

  return {
    boardProps: {
      theme: prefs.boardTheme,
      showCoordinates: prefs.showCoordinates,
      showLegalMoves: prefs.showLegalMoves,
      autoPromotion: prefs.autoPromotion,
      moveInput: prefs.moveInput,
    },
    lastMoveHighlight,
  };
}
