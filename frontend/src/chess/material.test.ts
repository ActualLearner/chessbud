import { describe, expect, it } from 'vitest';
import { capturedFromFen } from './material';
import { DEFAULT_FEN } from './fen';

describe('capturedFromFen', () => {
  it('reports nothing captured at the start', () => {
    expect(capturedFromFen(DEFAULT_FEN)).toEqual({ byWhite: [], byBlack: [], diff: 0 });
  });

  it('lists captures for each side, most valuable first', () => {
    // White has taken a knight and a pawn; Black has taken a pawn.
    const fen = 'r1bqkbnr/ppp2ppp/8/8/8/8/PPP1PPPP/RNBQKBNR w KQkq - 0 5';
    const summary = capturedFromFen(fen);
    expect(summary.byWhite).toEqual(['n', 'p', 'p']);
    expect(summary.byBlack).toEqual(['p']);
    expect(summary.diff).toBe(4);
  });

  it('does not count promoted pawns as captured', () => {
    // White's h-pawn promoted to a second queen and White's h-rook is gone.
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKBNQ w Qkq - 0 30';
    const summary = capturedFromFen(fen);
    expect(summary.byBlack).toEqual(['r']);
    expect(summary.byWhite).toEqual([]);
    // Extra queen (+9) minus the rook (-5) and the promoted pawn (-1).
    expect(summary.diff).toBe(3);
  });

  it('handles bare kings', () => {
    const summary = capturedFromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 80');
    expect(summary.byWhite).toHaveLength(15);
    expect(summary.byBlack).toHaveLength(15);
    expect(summary.diff).toBe(0);
  });
});
