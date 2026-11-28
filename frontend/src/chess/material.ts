import type { Color, PieceType } from './types';

export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const START_COUNTS: Record<Exclude<PieceType, 'k'>, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const DISPLAY_ORDER: Exclude<PieceType, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];

export interface CapturedSummary {
  /** Pieces White has captured (i.e. missing black pieces), most valuable first. */
  byWhite: PieceType[];
  /** Pieces Black has captured (i.e. missing white pieces), most valuable first. */
  byBlack: PieceType[];
  /** Material difference in pawns, positive when White is ahead. */
  diff: number;
}

/**
 * Work out captured pieces from a FEN's piece placement.
 *
 * Promotions make a side have more of a piece than it started with; the extra
 * piece is not counted as a capture, and the promoted pawn is then missing, so
 * it is not counted as captured either.
 */
export function capturedFromFen(fen: string): CapturedSummary {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  const counts: Record<Color, Record<Exclude<PieceType, 'k'>, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const ch of placement) {
    const lower = ch.toLowerCase();
    if (!'pnbrq'.includes(lower) || ch === '/') continue;
    const type = lower as Exclude<PieceType, 'k'>;
    const color: Color = ch === lower ? 'b' : 'w';
    counts[color][type] += 1;
    if (color === 'w') whiteMaterial += PIECE_VALUES[type];
    else blackMaterial += PIECE_VALUES[type];
  }

  const missing = (color: Color): PieceType[] => {
    const own = counts[color];
    // Each promoted piece beyond the starting count came from a pawn.
    let promotions = 0;
    for (const type of ['n', 'b', 'r', 'q'] as const) {
      promotions += Math.max(0, own[type] - START_COUNTS[type]);
    }
    const result: PieceType[] = [];
    for (const type of DISPLAY_ORDER) {
      let gone = Math.max(0, START_COUNTS[type] - own[type]);
      if (type === 'p') gone = Math.max(0, gone - promotions);
      for (let i = 0; i < gone; i++) result.push(type);
    }
    return result;
  };

  return {
    byWhite: missing('b'),
    byBlack: missing('w'),
    diff: whiteMaterial - blackMaterial,
  };
}
