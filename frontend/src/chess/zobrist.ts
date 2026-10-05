import type { BoardState, CastlingRights, Color, PieceType } from './types';
import { fileOf, isValid0x88 } from './squares';

const PIECE_INDEX: Record<Color, Record<PieceType, number>> = {
  w: { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 },
  b: { p: 6, n: 7, b: 8, r: 9, q: 10, k: 11 },
};

// Deterministic 64-bit SplitMix64 PRNG for reproducible Zobrist hashes
function createSplitMix64(seed: bigint): () => bigint {
  let s = BigInt.asUintN(64, seed);
  return () => {
    s = BigInt.asUintN(64, s + 0x9e3779b97f4a7c15n);
    let z = s;
    z = BigInt.asUintN(64, (z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n);
    z = BigInt.asUintN(64, (z ^ (z >> 27n)) * 0x94d049bb133111ebn);
    return BigInt.asUintN(64, z ^ (z >> 31n));
  };
}

const nextRand = createSplitMix64(0x4368657373427564n); // "ChessBud"

// 12 pieces x 64 compact squares
const PIECE_KEYS: bigint[][] = Array.from({ length: 12 }, () =>
  Array.from({ length: 64 }, () => nextRand())
);
const TURN_KEY: bigint = nextRand();
const CASTLING_KEYS: bigint[] = Array.from({ length: 16 }, () => nextRand());
const EP_FILE_KEYS: bigint[] = Array.from({ length: 8 }, () => nextRand());

function toCompact64(sq0x88: number): number {
  return ((sq0x88 >> 4) << 3) | (sq0x88 & 7);
}

export function castlingMask(c: CastlingRights): number {
  return (c.wK ? 1 : 0) | (c.wQ ? 2 : 0) | (c.bK ? 4 : 0) | (c.bQ ? 8 : 0);
}

export function pieceZobristKey(color: Color, type: PieceType, sq0x88: number): bigint {
  const pIdx = PIECE_INDEX[color][type];
  return PIECE_KEYS[pIdx]?.[toCompact64(sq0x88)] ?? 0n;
}

export function computeZobristHash(state: BoardState): bigint {
  let h = 0n;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = (row << 4) | col;
      const p = state.board[sq];
      if (p) {
        h ^= pieceZobristKey(p.color, p.type, sq);
      }
    }
  }
  if (state.turn === 'b') {
    h ^= TURN_KEY;
  }
  h ^= CASTLING_KEYS[castlingMask(state.castling)] ?? 0n;
  if (state.epSquare !== -1 && isValid0x88(state.epSquare)) {
    h ^= EP_FILE_KEYS[fileOf(state.epSquare)] ?? 0n;
  }
  return h;
}

export function toggleTurnKey(hash: bigint): bigint {
  return hash ^ TURN_KEY;
}

export function toggleCastlingKey(hash: bigint, oldC: CastlingRights, newC: CastlingRights): bigint {
  return hash ^ (CASTLING_KEYS[castlingMask(oldC)] ?? 0n) ^ (CASTLING_KEYS[castlingMask(newC)] ?? 0n);
}

export function toggleEpKey(hash: bigint, epSquare: number): bigint {
  if (epSquare === -1 || !isValid0x88(epSquare)) return hash;
  return hash ^ (EP_FILE_KEYS[fileOf(epSquare)] ?? 0n);
}
