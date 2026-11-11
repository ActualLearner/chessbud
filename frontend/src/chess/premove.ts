import { ChessGame } from './game';
import { FILES, RANKS } from './squares';
import type { Color, Piece, Square } from './types';

/**
 * Squares a piece could premove to, based on geometry rather than legality.
 *
 * A premove is entered while the opponent is still to move, so the position
 * will change before it is played. Following the usual convention:
 *  - the player's own pieces block sliding moves (they cannot move first),
 *  - opponent pieces do not block, since they may move away,
 *  - pawns may always premove diagonally, as something may be captured there,
 *  - the king may premove to its castling squares from its starting square.
 *
 * Legality is checked again when the premove is actually played.
 */

const KNIGHT_STEPS: readonly [number, number][] = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const KING_STEPS: readonly [number, number][] = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];
const ROOK_DIRS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS: readonly [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function toSquare(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  const f = FILES[file];
  const r = RANKS[rank];
  return f && r ? (`${f}${r}`) : null;
}

function coords(square: Square): [number, number] {
  return [FILES.indexOf(square[0] as (typeof FILES)[number]), RANKS.indexOf(square[1] as (typeof RANKS)[number])];
}

export function premoveTargets(fen: string, from: Square, color: Color): Square[] {
  let game: ChessGame;
  try {
    game = new ChessGame(fen);
  } catch {
    return [];
  }
  const piece = game.get(from);
  if (!piece || piece.color !== color) return [];

  const ownAt = (sq: Square): boolean => {
    const p: Piece | undefined = game.get(sq);
    return Boolean(p && p.color === color);
  };
  const [file, rank] = coords(from);
  const targets = new Set<Square>();

  const addStep = (df: number, dr: number) => {
    const sq = toSquare(file + df, rank + dr);
    if (sq && !ownAt(sq)) targets.add(sq);
  };
  const addRays = (dirs: readonly [number, number][]) => {
    for (const [df, dr] of dirs) {
      for (let i = 1; i < 8; i++) {
        const sq = toSquare(file + df * i, rank + dr * i);
        if (!sq || ownAt(sq)) break;
        targets.add(sq);
      }
    }
  };

  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? 1 : -1;
      const startRank = color === 'w' ? 1 : 6;
      addStep(0, dir);
      if (rank === startRank) {
        const between = toSquare(file, rank + dir);
        if (between && !ownAt(between)) addStep(0, dir * 2);
      }
      addStep(-1, dir);
      addStep(1, dir);
      break;
    }
    case 'n':
      for (const [df, dr] of KNIGHT_STEPS) addStep(df, dr);
      break;
    case 'b':
      addRays(BISHOP_DIRS);
      break;
    case 'r':
      addRays(ROOK_DIRS);
      break;
    case 'q':
      addRays(ROOK_DIRS);
      addRays(BISHOP_DIRS);
      break;
    case 'k': {
      for (const [df, dr] of KING_STEPS) addStep(df, dr);
      const homeRank = color === 'w' ? 0 : 7;
      if (file === 4 && rank === homeRank) {
        const rights = fen.split(' ')[2] ?? '-';
        const [kingSide, queenSide] = color === 'w' ? ['K', 'Q'] : ['k', 'q'];
        const g = toSquare(6, homeRank);
        const c = toSquare(2, homeRank);
        if (g && rights.includes(kingSide) && !ownAt(g)) targets.add(g);
        if (c && rights.includes(queenSide) && !ownAt(c)) targets.add(c);
      }
      break;
    }
  }
  return [...targets];
}

export interface Premove {
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

/**
 * Try to play a queued premove in the current position. Returns the SAN of the
 * move when it is legal now, otherwise null (the caller should drop it).
 */
export function resolvePremove(fen: string, premove: Premove): string | null {
  try {
    const game = new ChessGame(fen);
    const piece = game.get(premove.from);
    if (!piece || piece.color !== game.turn()) return null;
    const legal = game.moves({ square: premove.from, verbose: true }).find((m) => m.to === premove.to);
    if (!legal) return null;
    const result = game.move({
      from: premove.from,
      to: premove.to,
      ...(legal.promotion ? { promotion: premove.promotion ?? 'q' } : {}),
    });
    return result.san;
  } catch {
    return null;
  }
}
