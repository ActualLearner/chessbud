import { EMPTY, index0x88ToSquare, make0x88, squareTo0x88 } from './squares';
import type { BoardState, CastlingRights, Color, Piece, PieceType } from './types';
import { computeZobristHash } from './zobrist';

export const DEFAULT_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const CHAR_TO_PIECE: Record<string, Piece> = {
  P: { type: 'p', color: 'w' },
  N: { type: 'n', color: 'w' },
  B: { type: 'b', color: 'w' },
  R: { type: 'r', color: 'w' },
  Q: { type: 'q', color: 'w' },
  K: { type: 'k', color: 'w' },
  p: { type: 'p', color: 'b' },
  n: { type: 'n', color: 'b' },
  b: { type: 'b', color: 'b' },
  r: { type: 'r', color: 'b' },
  q: { type: 'q', color: 'b' },
  k: { type: 'k', color: 'b' },
};

const PIECE_TO_CHAR: Record<Color, Record<PieceType, string>> = {
  w: { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' },
  b: { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' },
};

export function validateFen(fen: string): { valid: boolean; error?: string } {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4 || parts.length > 6) {
    return { valid: false, error: 'FEN must contain 4 to 6 space-separated fields' };
  }

  const [placement, activeColor, castlingStr, epStr, halfStr = '0', fullStr = '1'] = parts;
  if (!placement || !activeColor || !castlingStr || !epStr) {
    return { valid: false, error: 'Missing required FEN field' };
  }

  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    return { valid: false, error: 'Piece placement must contain 8 ranks' };
  }

  let whiteKings = 0;
  let blackKings = 0;
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r] ?? '';
    let cols = 0;
    let prevWasDigit = false;
    for (const ch of rankStr) {
      if (ch >= '1' && ch <= '8') {
        if (prevWasDigit) {
          return { valid: false, error: 'Adjacent digits in FEN rank' };
        }
        cols += Number(ch);
        prevWasDigit = true;
      } else {
        const piece = CHAR_TO_PIECE[ch];
        if (!piece) {
          return { valid: false, error: `Invalid piece character "${ch}"` };
        }
        if (piece.type === 'p' && (r === 0 || r === 7)) {
          return { valid: false, error: 'Pawns cannot be placed on rank 1 or 8' };
        }
        if (piece.type === 'k') {
          if (piece.color === 'w') whiteKings++;
          else blackKings++;
        }
        cols++;
        prevWasDigit = false;
      }
    }
    if (cols !== 8) {
      return { valid: false, error: `Rank ${String(8 - r)} does not sum to 8 squares` };
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) {
    return { valid: false, error: 'Board must contain exactly one White king and one Black king' };
  }

  if (activeColor !== 'w' && activeColor !== 'b') {
    return { valid: false, error: 'Active color must be "w" or "b"' };
  }

  if (castlingStr !== '-' && !/^[KQkq]{1,4}$/.test(castlingStr)) {
    return { valid: false, error: 'Invalid castling rights field' };
  }

  if (epStr !== '-') {
    const epSq = squareTo0x88(epStr);
    if (epSq === -1) {
      return { valid: false, error: 'Invalid en passant target square' };
    }
    const epRank = epStr[1];
    if ((activeColor === 'w' && epRank !== '6') || (activeColor === 'b' && epRank !== '3')) {
      return { valid: false, error: 'En passant target square incompatible with side to move' };
    }
  }

  const half = Number(halfStr);
  const full = Number(fullStr);
  if (!Number.isInteger(half) || half < 0) {
    return { valid: false, error: 'Halfmove clock must be a non-negative integer' };
  }
  if (!Number.isInteger(full) || full < 1) {
    return { valid: false, error: 'Fullmove number must be a positive integer' };
  }

  return { valid: true };
}

export function parseFen(fen: string): BoardState {
  const check = validateFen(fen);
  if (!check.valid) {
    throw new Error(`Invalid FEN: ${check.error ?? 'Unknown error'} (${fen})`);
  }

  const [placement, activeColor, castlingStr, epStr, halfStr = '0', fullStr = '1'] = fen
    .trim()
    .split(/\s+/);

  const board: (Piece | null)[] = new Array<Piece | null>(128).fill(null);
  const kings = { w: EMPTY, b: EMPTY };

  const ranks = (placement ?? '').split('/');
  for (let row = 0; row < 8; row++) {
    let col = 0;
    for (const ch of ranks[row] ?? '') {
      if (ch >= '1' && ch <= '8') {
        col += Number(ch);
      } else {
        const piece = CHAR_TO_PIECE[ch];
        if (piece) {
          const sq = make0x88(row, col);
          board[sq] = { ...piece };
          if (piece.type === 'k') {
            kings[piece.color] = sq;
          }
        }
        col++;
      }
    }
  }

  const castling: CastlingRights = {
    wK: (castlingStr ?? '').includes('K'),
    wQ: (castlingStr ?? '').includes('Q'),
    bK: (castlingStr ?? '').includes('k'),
    bQ: (castlingStr ?? '').includes('q'),
  };

  const epSquare = epStr && epStr !== '-' ? squareTo0x88(epStr) : EMPTY;

  const state: BoardState = {
    board,
    turn: activeColor === 'b' ? 'b' : 'w',
    castling,
    epSquare,
    halfMoves: Number(halfStr),
    fullMoves: Number(fullStr),
    kings,
    hash: 0n,
  };
  state.hash = computeZobristHash(state);
  return state;
}

export function serializeFen(state: BoardState): string {
  const rankStrings: string[] = [];
  for (let row = 0; row < 8; row++) {
    let emptyCount = 0;
    let rankStr = '';
    for (let col = 0; col < 8; col++) {
      const piece = state.board[make0x88(row, col)];
      if (!piece) {
        emptyCount++;
      } else {
        if (emptyCount > 0) {
          rankStr += String(emptyCount);
          emptyCount = 0;
        }
        rankStr += PIECE_TO_CHAR[piece.color][piece.type];
      }
    }
    if (emptyCount > 0) {
      rankStr += String(emptyCount);
    }
    rankStrings.push(rankStr);
  }

  let castling = '';
  if (state.castling.wK) castling += 'K';
  if (state.castling.wQ) castling += 'Q';
  if (state.castling.bK) castling += 'k';
  if (state.castling.bQ) castling += 'q';
  if (!castling) castling = '-';

  const ep = state.epSquare === EMPTY ? '-' : index0x88ToSquare(state.epSquare);

  return `${rankStrings.join('/')} ${state.turn} ${castling} ${ep} ${String(state.halfMoves)} ${String(state.fullMoves)}`;
}
