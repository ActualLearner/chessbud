import { inCheck } from './attacks';
import { applyInternalMove, generateLegalMoves, revertInternalMove } from './movegen';
import { fileOf, index0x88ToSquare, rankOf, squareTo0x88 } from './squares';
import type { BoardState, InternalMove, PromotionPiece } from './types';

function disambiguate(move: InternalMove, legalMoves: InternalMove[]): string {
  if (move.piece === 'p' || move.piece === 'k') return '';
  let samePiece = 0;
  let sameRank = 0;
  let sameFile = 0;

  for (const other of legalMoves) {
    if (other.from !== move.from && other.to === move.to && other.piece === move.piece) {
      samePiece++;
      if (rankOf(other.from) === rankOf(move.from)) sameRank++;
      if (fileOf(other.from) === fileOf(move.from)) sameFile++;
    }
  }

  if (samePiece === 0) return '';
  const sq = index0x88ToSquare(move.from);
  if (sameRank > 0 && sameFile > 0) return sq;
  if (sameFile > 0) return sq[1] ?? '';
  return sq[0] ?? '';
}

export function moveToSan(state: BoardState, move: InternalMove, legalMoves: InternalMove[]): string {
  let out = '';

  if (move.isCastleKing) {
    out = 'O-O';
  } else if (move.isCastleQueen) {
    out = 'O-O-O';
  } else {
    const fromSq = index0x88ToSquare(move.from);
    const toSq = index0x88ToSquare(move.to);

    if (move.piece !== 'p') {
      out += move.piece.toUpperCase();
      out += disambiguate(move, legalMoves);
    } else if (move.captured) {
      out += fromSq[0] ?? '';
    }

    if (move.captured) {
      out += 'x';
    }
    out += toSq;

    if (move.promotion) {
      out += `=${move.promotion.toUpperCase()}`;
    }
  }

  const undo = applyInternalMove(state, move);
  if (inCheck(state)) {
    const nextLegal = generateLegalMoves(state);
    out += nextLegal.length === 0 ? '#' : '+';
  }
  revertInternalMove(state, undo);

  return out;
}

export function moveFlags(move: InternalMove): string {
  if (move.isCastleKing) return 'k';
  if (move.isCastleQueen) return 'q';
  if (move.isEnPassant) return 'e';
  let flags = '';
  if (move.isBigPawn) flags += 'b';
  if (move.captured) flags += 'c';
  if (move.promotion) flags += 'p';
  return flags || 'n';
}

export function moveToLan(move: InternalMove): string {
  return `${index0x88ToSquare(move.from)}${index0x88ToSquare(move.to)}${move.promotion ?? ''}`;
}

export function stripSanAnnotations(raw: string): string {
  return raw
    .trim()
    .replace(/[+#!?]+$/g, '')
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O');
}

export function findMoveBySan(
  state: BoardState,
  sanInput: string,
  legalMoves: InternalMove[]
): InternalMove | null {
  const cleanTarget = stripSanAnnotations(sanInput);
  if (!cleanTarget) return null;

  // Fast exact SAN check
  for (const m of legalMoves) {
    const mSan = stripSanAnnotations(moveToSan(state, m, legalMoves));
    if (mSan === cleanTarget) {
      return m;
    }
  }

  // Case-insensitive castling / sloppy promotion fallback (e.g. "e8Q" vs "e8=Q")
  const normalizedTarget = cleanTarget.replace(/=([QRBNqrbn])$/, (_, p: string) => `=${p.toUpperCase()}`);
  for (const m of legalMoves) {
    const mSan = stripSanAnnotations(moveToSan(state, m, legalMoves));
    if (mSan === normalizedTarget) return m;
    if (mSan.replace('=', '') === normalizedTarget.replace('=', '')) return m;
  }

  // UCI notation fallback (e.g. e2e4 or e7e8q)
  if (/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(cleanTarget)) {
    const fromSq = squareTo0x88(cleanTarget.slice(0, 2));
    const toSq = squareTo0x88(cleanTarget.slice(2, 4));
    const promo = cleanTarget[4]?.toLowerCase() as PromotionPiece | undefined;
    return (
      legalMoves.find(
        (m) => m.from === fromSq && m.to === toSq && (promo ? m.promotion === promo : !m.promotion)
      ) ?? null
    );
  }

  return null;
}
