import {
  BISHOP_OFFSETS,
  KING_OFFSETS,
  KNIGHT_OFFSETS,
  PAWN_OFFSETS,
  ROOK_OFFSETS,
  inCheck,
  isSquareAttacked,
} from './attacks';
import { EMPTY, isValid0x88, oppositeColor, rankOf } from './squares';
import type { BoardState, Color, InternalMove, Piece, PromotionPiece, UndoRecord } from './types';
import { pieceZobristKey, toggleCastlingKey, toggleEpKey, toggleTurnKey } from './zobrist';

const PROMOTIONS: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

const CASTLE_SQUARES = {
  wK: { kingFrom: 0x74, f: 0x75, g: 0x76, rookFrom: 0x77 },
  wQ: { kingFrom: 0x74, d: 0x73, c: 0x72, b: 0x71, rookFrom: 0x70 },
  bK: { kingFrom: 0x04, f: 0x05, g: 0x06, rookFrom: 0x07 },
  bQ: { kingFrom: 0x04, d: 0x03, c: 0x02, b: 0x01, rookFrom: 0x00 },
} as const;

function pushPawnMoves(
  state: BoardState,
  from: number,
  color: Color,
  moves: InternalMove[]
): void {
  const forward = color === 'w' ? -16 : 16;
  const startRow = color === 'w' ? 6 : 1;
  const promoRow = color === 'w' ? 0 : 7;
  const opp = oppositeColor(color);

  // Single push
  const oneStep = from + forward;
  if (isValid0x88(oneStep) && !state.board[oneStep]) {
    if (rankOf(oneStep) === promoRow) {
      for (const promo of PROMOTIONS) {
        moves.push({ from, to: oneStep, piece: 'p', color, promotion: promo });
      }
    } else {
      moves.push({ from, to: oneStep, piece: 'p', color });
      // Double push
      if (rankOf(from) === startRow) {
        const twoStep = oneStep + forward;
        if (isValid0x88(twoStep) && !state.board[twoStep]) {
          moves.push({ from, to: twoStep, piece: 'p', color, isBigPawn: true });
        }
      }
    }
  }

  // Captures & en passant
  for (const offset of PAWN_OFFSETS[color]) {
    const to = from + offset;
    if (!isValid0x88(to)) continue;
    const target = state.board[to];
    if (target && target.color === opp) {
      if (rankOf(to) === promoRow) {
        for (const promo of PROMOTIONS) {
          moves.push({
            from,
            to,
            piece: 'p',
            color,
            captured: target.type,
            promotion: promo,
          });
        }
      } else {
        moves.push({ from, to, piece: 'p', color, captured: target.type });
      }
    } else if (to === state.epSquare) {
      moves.push({
        from,
        to,
        piece: 'p',
        color,
        captured: 'p',
        isEnPassant: true,
      });
    }
  }
}

function pushSlidingMoves(
  state: BoardState,
  from: number,
  piece: 'b' | 'r' | 'q',
  color: Color,
  offsets: readonly number[],
  moves: InternalMove[]
): void {
  const opp = oppositeColor(color);
  for (const delta of offsets) {
    let to = from + delta;
    while (isValid0x88(to)) {
      const target = state.board[to];
      if (!target) {
        moves.push({ from, to, piece, color });
      } else {
        if (target.color === opp) {
          moves.push({ from, to, piece, color, captured: target.type });
        }
        break;
      }
      to += delta;
    }
  }
}

export function generatePseudoLegalMoves(state: BoardState, filterSquare?: number): InternalMove[] {
  const moves: InternalMove[] = [];
  const us = state.turn;
  const opp = oppositeColor(us);

  const inspectSquare = (sq: number) => {
    const piece = state.board[sq];
    if (!piece || piece.color !== us) return;

    switch (piece.type) {
      case 'p':
        pushPawnMoves(state, sq, us, moves);
        break;
      case 'n':
        for (const delta of KNIGHT_OFFSETS) {
          const to = sq + delta;
          if (!isValid0x88(to)) continue;
          const target = state.board[to];
          if (!target) {
            moves.push({ from: sq, to, piece: 'n', color: us });
          } else if (target.color === opp) {
            moves.push({ from: sq, to, piece: 'n', color: us, captured: target.type });
          }
        }
        break;
      case 'b':
        pushSlidingMoves(state, sq, 'b', us, BISHOP_OFFSETS, moves);
        break;
      case 'r':
        pushSlidingMoves(state, sq, 'r', us, ROOK_OFFSETS, moves);
        break;
      case 'q':
        pushSlidingMoves(state, sq, 'q', us, [...BISHOP_OFFSETS, ...ROOK_OFFSETS], moves);
        break;
      case 'k':
        for (const delta of KING_OFFSETS) {
          const to = sq + delta;
          if (!isValid0x88(to)) continue;
          const target = state.board[to];
          if (!target) {
            moves.push({ from: sq, to, piece: 'k', color: us });
          } else if (target.color === opp) {
            moves.push({ from: sq, to, piece: 'k', color: us, captured: target.type });
          }
        }
        // Castling
        if (us === 'w' && sq === CASTLE_SQUARES.wK.kingFrom) {
          if (
            state.castling.wK &&
            !state.board[CASTLE_SQUARES.wK.f] &&
            !state.board[CASTLE_SQUARES.wK.g] &&
            state.board[CASTLE_SQUARES.wK.rookFrom]?.type === 'r' &&
            state.board[CASTLE_SQUARES.wK.rookFrom]?.color === 'w' &&
            !isSquareAttacked(state, CASTLE_SQUARES.wK.kingFrom, 'b') &&
            !isSquareAttacked(state, CASTLE_SQUARES.wK.f, 'b') &&
            !isSquareAttacked(state, CASTLE_SQUARES.wK.g, 'b')
          ) {
            moves.push({ from: sq, to: CASTLE_SQUARES.wK.g, piece: 'k', color: 'w', isCastleKing: true });
          }
          if (
            state.castling.wQ &&
            !state.board[CASTLE_SQUARES.wQ.d] &&
            !state.board[CASTLE_SQUARES.wQ.c] &&
            !state.board[CASTLE_SQUARES.wQ.b] &&
            state.board[CASTLE_SQUARES.wQ.rookFrom]?.type === 'r' &&
            state.board[CASTLE_SQUARES.wQ.rookFrom]?.color === 'w' &&
            !isSquareAttacked(state, CASTLE_SQUARES.wQ.kingFrom, 'b') &&
            !isSquareAttacked(state, CASTLE_SQUARES.wQ.d, 'b') &&
            !isSquareAttacked(state, CASTLE_SQUARES.wQ.c, 'b')
          ) {
            moves.push({ from: sq, to: CASTLE_SQUARES.wQ.c, piece: 'k', color: 'w', isCastleQueen: true });
          }
        } else if (us === 'b' && sq === CASTLE_SQUARES.bK.kingFrom) {
          if (
            state.castling.bK &&
            !state.board[CASTLE_SQUARES.bK.f] &&
            !state.board[CASTLE_SQUARES.bK.g] &&
            state.board[CASTLE_SQUARES.bK.rookFrom]?.type === 'r' &&
            state.board[CASTLE_SQUARES.bK.rookFrom]?.color === 'b' &&
            !isSquareAttacked(state, CASTLE_SQUARES.bK.kingFrom, 'w') &&
            !isSquareAttacked(state, CASTLE_SQUARES.bK.f, 'w') &&
            !isSquareAttacked(state, CASTLE_SQUARES.bK.g, 'w')
          ) {
            moves.push({ from: sq, to: CASTLE_SQUARES.bK.g, piece: 'k', color: 'b', isCastleKing: true });
          }
          if (
            state.castling.bQ &&
            !state.board[CASTLE_SQUARES.bQ.d] &&
            !state.board[CASTLE_SQUARES.bQ.c] &&
            !state.board[CASTLE_SQUARES.bQ.b] &&
            state.board[CASTLE_SQUARES.bQ.rookFrom]?.type === 'r' &&
            state.board[CASTLE_SQUARES.bQ.rookFrom]?.color === 'b' &&
            !isSquareAttacked(state, CASTLE_SQUARES.bQ.kingFrom, 'w') &&
            !isSquareAttacked(state, CASTLE_SQUARES.bQ.d, 'w') &&
            !isSquareAttacked(state, CASTLE_SQUARES.bQ.c, 'w')
          ) {
            moves.push({ from: sq, to: CASTLE_SQUARES.bQ.c, piece: 'k', color: 'b', isCastleQueen: true });
          }
        }
        break;
    }
  };

  if (filterSquare !== undefined) {
    if (isValid0x88(filterSquare)) {
      inspectSquare(filterSquare);
    }
    return moves;
  }

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      inspectSquare((row << 4) | col);
    }
  }
  return moves;
}

export function applyInternalMove(state: BoardState, move: InternalMove, san = '', beforeFen = ''): UndoRecord {
  const capturedSquare = move.isEnPassant
    ? move.to + (move.color === 'w' ? 16 : -16)
    : move.to;
  const capturedPiece = state.board[capturedSquare] ? { ...state.board[capturedSquare] } : null;

  const undo: UndoRecord = {
    move,
    castling: { ...state.castling },
    epSquare: state.epSquare,
    halfMoves: state.halfMoves,
    fullMoves: state.fullMoves,
    kings: { ...state.kings },
    capturedSquare,
    capturedPiece,
    hash: state.hash,
    san,
    beforeFen,
  };

  let h = state.hash;
  h = toggleEpKey(h, state.epSquare);

  // Remove moving piece from origin
  const movingPiece = state.board[move.from];
  if (movingPiece) {
    h ^= pieceZobristKey(movingPiece.color, movingPiece.type, move.from);
  }
  state.board[move.from] = null;

  // Remove captured piece
  if (capturedPiece) {
    h ^= pieceZobristKey(capturedPiece.color, capturedPiece.type, capturedSquare);
    if (move.isEnPassant) {
      state.board[capturedSquare] = null;
    }
  }

  // Place moved/promoted piece
  const placedPiece: Piece = {
    type: move.promotion ?? move.piece,
    color: move.color,
  };
  state.board[move.to] = placedPiece;
  h ^= pieceZobristKey(placedPiece.color, placedPiece.type, move.to);

  if (move.piece === 'k') {
    state.kings[move.color] = move.to;
  }

  // Move rook on castling
  if (move.isCastleKing) {
    const rFrom = move.color === 'w' ? CASTLE_SQUARES.wK.rookFrom : CASTLE_SQUARES.bK.rookFrom;
    const rTo = move.color === 'w' ? CASTLE_SQUARES.wK.f : CASTLE_SQUARES.bK.f;
    const rook = state.board[rFrom];
    state.board[rFrom] = null;
    state.board[rTo] = rook ?? { type: 'r', color: move.color };
    h ^= pieceZobristKey(move.color, 'r', rFrom);
    h ^= pieceZobristKey(move.color, 'r', rTo);
  } else if (move.isCastleQueen) {
    const rFrom = move.color === 'w' ? CASTLE_SQUARES.wQ.rookFrom : CASTLE_SQUARES.bQ.rookFrom;
    const rTo = move.color === 'w' ? CASTLE_SQUARES.wQ.d : CASTLE_SQUARES.bQ.d;
    const rook = state.board[rFrom];
    state.board[rFrom] = null;
    state.board[rTo] = rook ?? { type: 'r', color: move.color };
    h ^= pieceZobristKey(move.color, 'r', rFrom);
    h ^= pieceZobristKey(move.color, 'r', rTo);
  }

  // Update castling rights
  const oldCastling = { ...state.castling };
  if (move.piece === 'k') {
    if (move.color === 'w') {
      state.castling.wK = false;
      state.castling.wQ = false;
    } else {
      state.castling.bK = false;
      state.castling.bQ = false;
    }
  }
  if (move.from === 0x77 || move.to === 0x77) state.castling.wK = false;
  if (move.from === 0x70 || move.to === 0x70) state.castling.wQ = false;
  if (move.from === 0x07 || move.to === 0x07) state.castling.bK = false;
  if (move.from === 0x00 || move.to === 0x00) state.castling.bQ = false;
  h = toggleCastlingKey(h, oldCastling, state.castling);

  // Update en passant square
  if (move.isBigPawn) {
    state.epSquare = (move.from + move.to) >> 1;
    h = toggleEpKey(h, state.epSquare);
  } else {
    state.epSquare = EMPTY;
  }

  // Clocks & turn
  if (move.piece === 'p' || capturedPiece) {
    state.halfMoves = 0;
  } else {
    state.halfMoves += 1;
  }
  if (move.color === 'b') {
    state.fullMoves += 1;
  }

  state.turn = oppositeColor(state.turn);
  state.hash = toggleTurnKey(h);
  return undo;
}

export function revertInternalMove(state: BoardState, undo: UndoRecord): void {
  const { move } = undo;
  state.turn = move.color;
  state.castling = { ...undo.castling };
  state.epSquare = undo.epSquare;
  state.halfMoves = undo.halfMoves;
  state.fullMoves = undo.fullMoves;
  state.kings = { ...undo.kings };
  state.hash = undo.hash;

  // Restore moved piece to origin
  state.board[move.from] = { type: move.piece, color: move.color };
  state.board[move.to] = null;

  // Restore captured piece
  if (undo.capturedPiece) {
    state.board[undo.capturedSquare] = { ...undo.capturedPiece };
  }

  // Revert rook on castling
  if (move.isCastleKing) {
    const rFrom = move.color === 'w' ? CASTLE_SQUARES.wK.rookFrom : CASTLE_SQUARES.bK.rookFrom;
    const rTo = move.color === 'w' ? CASTLE_SQUARES.wK.f : CASTLE_SQUARES.bK.f;
    state.board[rFrom] = { type: 'r', color: move.color };
    state.board[rTo] = null;
  } else if (move.isCastleQueen) {
    const rFrom = move.color === 'w' ? CASTLE_SQUARES.wQ.rookFrom : CASTLE_SQUARES.bQ.rookFrom;
    const rTo = move.color === 'w' ? CASTLE_SQUARES.wQ.d : CASTLE_SQUARES.bQ.d;
    state.board[rFrom] = { type: 'r', color: move.color };
    state.board[rTo] = null;
  }
}

export function generateLegalMoves(state: BoardState, filterSquare?: number): InternalMove[] {
  const pseudo = generatePseudoLegalMoves(state, filterSquare);
  const legal: InternalMove[] = [];
  const us = state.turn;
  for (const m of pseudo) {
    const undo = applyInternalMove(state, m);
    if (!inCheck(state, us)) {
      legal.push(m);
    }
    revertInternalMove(state, undo);
  }
  return legal;
}

export function perft(state: BoardState, depth: number): number {
  if (depth <= 0) return 1;
  const moves = generateLegalMoves(state);
  if (depth === 1) return moves.length;

  let nodes = 0;
  for (const m of moves) {
    const undo = applyInternalMove(state, m);
    nodes += perft(state, depth - 1);
    revertInternalMove(state, undo);
  }
  return nodes;
}
