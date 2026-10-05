import type { Color, FileChar, RankChar, Square } from './types';

export const FILES: readonly FileChar[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS: readonly RankChar[] = ['1', '2', '3', '4', '5', '6', '7', '8'];

export const EMPTY = -1;

// 0x88 coordinate helpers:
// Row 0 = rank 8 (top), Row 7 = rank 1 (bottom)
// Col 0 = file 'a', Col 7 = file 'h'
export function isValid0x88(sq: number): boolean {
  return (sq & 0x88) === 0;
}

export function rankOf(sq: number): number {
  return sq >> 4;
}

export function fileOf(sq: number): number {
  return sq & 7;
}

export function make0x88(row: number, col: number): number {
  return (row << 4) | col;
}

export function squareTo0x88(square: string): number {
  if (square.length !== 2) return -1;
  const fileIdx = square.charCodeAt(0) - 97; // 'a' = 97
  const rankNum = square.charCodeAt(1) - 48; // '1' = 49 -> 1..8
  if (fileIdx < 0 || fileIdx > 7 || rankNum < 1 || rankNum > 8) return -1;
  const row = 8 - rankNum;
  return (row << 4) | fileIdx;
}

export function index0x88ToSquare(sq: number): Square {
  const f = FILES[sq & 7];
  const r = RANKS[7 - (sq >> 4)];
  return `${f ?? 'a'}${r ?? '1'}`;
}

export function isSquare(value: string): value is Square {
  return squareTo0x88(value) !== -1;
}

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export function squareColor(square: Square): 'light' | 'dark' {
  const sq = squareTo0x88(square);
  return ((rankOf(sq) + fileOf(sq)) & 1) === 0 ? 'light' : 'dark';
}
