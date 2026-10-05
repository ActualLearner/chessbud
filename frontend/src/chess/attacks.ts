import { index0x88ToSquare, isValid0x88, oppositeColor, squareTo0x88 } from './squares';
import type { BoardState, Color, Square } from './types';

export const PAWN_OFFSETS: Record<Color, readonly [number, number]> = {
  w: [-17, -15],
  b: [15, 17],
};

export const KNIGHT_OFFSETS: readonly number[] = [-33, -31, -18, -14, 14, 18, 31, 33];
export const BISHOP_OFFSETS: readonly number[] = [-17, -15, 15, 17];
export const ROOK_OFFSETS: readonly number[] = [-16, -1, 1, 16];
export const QUEEN_OFFSETS: readonly number[] = [-17, -16, -15, -1, 1, 15, 16, 17];
export const KING_OFFSETS: readonly number[] = [-17, -16, -15, -1, 1, 15, 16, 17];

export function isSquareAttacked(state: BoardState, sq: number, byColor: Color): boolean {
  if (!isValid0x88(sq)) return false;

  // Pawn attackers sit behind the target square relative to their forward direction
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const delta of [15 * pawnDir, 17 * pawnDir]) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  for (const delta of KNIGHT_OFFSETS) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  for (const delta of KING_OFFSETS) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  for (const delta of BISHOP_OFFSETS) {
    let cur = sq + delta;
    while (isValid0x88(cur)) {
      const p = state.board[cur];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      cur += delta;
    }
  }

  for (const delta of ROOK_OFFSETS) {
    let cur = sq + delta;
    while (isValid0x88(cur)) {
      const p = state.board[cur];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      cur += delta;
    }
  }

  return false;
}

export function inCheck(state: BoardState, color: Color = state.turn): boolean {
  const kingSq = state.kings[color];
  if (!isValid0x88(kingSq)) return false;
  return isSquareAttacked(state, kingSq, oppositeColor(color));
}

export function getAttackers(state: BoardState, targetSquare: Square, byColor: Color): Square[] {
  const sq = squareTo0x88(targetSquare);
  if (sq === -1) return [];

  const attackers: Square[] = [];

  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const delta of [15 * pawnDir, 17 * pawnDir]) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'p') {
        attackers.push(index0x88ToSquare(attackerSq));
      }
    }
  }

  for (const delta of KNIGHT_OFFSETS) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'n') {
        attackers.push(index0x88ToSquare(attackerSq));
      }
    }
  }

  for (const delta of KING_OFFSETS) {
    const attackerSq = sq + delta;
    if (isValid0x88(attackerSq)) {
      const p = state.board[attackerSq];
      if (p && p.color === byColor && p.type === 'k') {
        attackers.push(index0x88ToSquare(attackerSq));
      }
    }
  }

  for (const delta of BISHOP_OFFSETS) {
    let cur = sq + delta;
    while (isValid0x88(cur)) {
      const p = state.board[cur];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) {
          attackers.push(index0x88ToSquare(cur));
        }
        break;
      }
      cur += delta;
    }
  }

  for (const delta of ROOK_OFFSETS) {
    let cur = sq + delta;
    while (isValid0x88(cur)) {
      const p = state.board[cur];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) {
          attackers.push(index0x88ToSquare(cur));
        }
        break;
      }
      cur += delta;
    }
  }

  return attackers;
}
