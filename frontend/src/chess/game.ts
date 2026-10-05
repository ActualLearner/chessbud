import { getAttackers, inCheck } from './attacks';
import { DEFAULT_FEN, parseFen, serializeFen } from './fen';
import { applyInternalMove, generateLegalMoves, perft, revertInternalMove } from './movegen';
import { formatPgnText, parsePgnText } from './pgn';
import { findMoveBySan, moveFlags, moveToLan, moveToSan } from './san';
import { index0x88ToSquare, make0x88, squareColor, squareTo0x88 } from './squares';
import type {
  BoardCell,
  BoardState,
  Color,
  InternalMove,
  MoveInput,
  MoveResult,
  PgnMoveMeta,
  Piece,
  PieceType,
  PromotionPiece,
  Square,
  UndoRecord,
} from './types';
import { computeZobristHash } from './zobrist';

export class ChessGame {
  private state: BoardState;
  private undoStack: UndoRecord[] = [];
  private hashCounts = new Map<bigint, number>();
  private headers: Record<string, string> = {};
  private commentsByPly: Record<number, string> = {};

  constructor(fen: string = DEFAULT_FEN) {
    this.state = parseFen(fen);
    this.recordCurrentHash();
  }

  private recordCurrentHash(): void {
    const prev = this.hashCounts.get(this.state.hash) ?? 0;
    this.hashCounts.set(this.state.hash, prev + 1);
  }

  private unrecordCurrentHash(): void {
    const prev = this.hashCounts.get(this.state.hash) ?? 0;
    if (prev <= 1) {
      this.hashCounts.delete(this.state.hash);
    } else {
      this.hashCounts.set(this.state.hash, prev - 1);
    }
  }

  public load(fen: string): void {
    this.state = parseFen(fen);
    this.undoStack = [];
    this.hashCounts.clear();
    this.commentsByPly = {};
    this.recordCurrentHash();
  }

  public reset(): void {
    this.headers = {};
    this.load(DEFAULT_FEN);
  }

  public fen(): string {
    return serializeFen(this.state);
  }

  public turn(): Color {
    return this.state.turn;
  }

  public zobristKey(): bigint {
    return this.state.hash;
  }

  public get(square: Square): Piece | undefined {
    const sq = squareTo0x88(square);
    if (sq === -1) return undefined;
    const p = this.state.board[sq];
    return p ? { ...p } : undefined;
  }

  public put(piece: Piece, square: Square): boolean {
    const sq = squareTo0x88(square);
    if (sq === -1) return false;
    this.state.board[sq] = { ...piece };
    if (piece.type === 'k') {
      this.state.kings[piece.color] = sq;
    }
    this.state.hash = computeZobristHash(this.state);
    return true;
  }

  public remove(square: Square): Piece | undefined {
    const sq = squareTo0x88(square);
    if (sq === -1) return undefined;
    const prev = this.state.board[sq];
    this.state.board[sq] = null;
    if (prev?.type === 'k') {
      this.state.kings[prev.color] = -1;
    }
    this.state.hash = computeZobristHash(this.state);
    return prev ?? undefined;
  }

  public board(): (BoardCell | null)[][] {
    const grid: (BoardCell | null)[][] = [];
    for (let row = 0; row < 8; row++) {
      const rankRow: (BoardCell | null)[] = [];
      for (let col = 0; col < 8; col++) {
        const sq = make0x88(row, col);
        const p = this.state.board[sq];
        if (p) {
          rankRow.push({
            square: index0x88ToSquare(sq),
            type: p.type,
            color: p.color,
          });
        } else {
          rankRow.push(null);
        }
      }
      grid.push(rankRow);
    }
    return grid;
  }

  public kingSquare(color: Color = this.state.turn): Square | null {
    const sq = this.state.kings[color];
    return sq >= 0 ? index0x88ToSquare(sq) : null;
  }

  public attackersOf(square: Square, byColor: Color): Square[] {
    return getAttackers(this.state, square, byColor);
  }

  public inCheck(): boolean {
    return inCheck(this.state, this.state.turn);
  }

  public isCheck(): boolean {
    return this.inCheck();
  }

  private toMoveResult(move: InternalMove, san: string, beforeFen: string, afterFen: string): MoveResult {
    const res: MoveResult = {
      color: move.color,
      from: index0x88ToSquare(move.from),
      to: index0x88ToSquare(move.to),
      piece: move.piece,
      flags: moveFlags(move),
      san,
      lan: moveToLan(move),
      before: beforeFen,
      after: afterFen,
    };
    if (move.captured) res.captured = move.captured;
    if (move.promotion) res.promotion = move.promotion;
    return res;
  }

  public moves(options: { square?: Square; verbose: true }): MoveResult[];
  public moves(options?: { square?: Square; verbose?: false }): string[];
  public moves(options?: { square?: Square; verbose?: boolean }): string[] | MoveResult[] {
    const filterSq = options?.square ? squareTo0x88(options.square) : undefined;
    const allLegal = generateLegalMoves(this.state);
    const filtered =
      filterSq !== undefined ? allLegal.filter((m) => m.from === filterSq) : allLegal;

    if (options?.verbose) {
      const before = this.fen();
      return filtered.map((m) => {
        const san = moveToSan(this.state, m, allLegal);
        const undo = applyInternalMove(this.state, m);
        const after = this.fen();
        revertInternalMove(this.state, undo);
        return this.toMoveResult(m, san, before, after);
      });
    }

    return filtered.map((m) => moveToSan(this.state, m, allLegal));
  }

  public move(input: MoveInput): MoveResult {
    const legalMoves = generateLegalMoves(this.state);
    let chosen: InternalMove | null = null;

    if (typeof input === 'string') {
      chosen = findMoveBySan(this.state, input, legalMoves);
    } else {
      const fromSq = squareTo0x88(input.from);
      const toSq = squareTo0x88(input.to);
      const promo = input.promotion?.toLowerCase() as PromotionPiece | undefined;
      chosen =
        legalMoves.find(
          (m) =>
            m.from === fromSq &&
            m.to === toSq &&
            (m.promotion ? m.promotion === (promo ?? 'q') : !promo)
        ) ?? null;
    }

    if (!chosen) {
      const desc = typeof input === 'string' ? input : `${input.from}->${input.to}${input.promotion ?? ''}`;
      throw new Error(`Illegal move: ${desc}`);
    }

    const beforeFen = this.fen();
    const san = moveToSan(this.state, chosen, legalMoves);
    const undo = applyInternalMove(this.state, chosen, san, beforeFen);
    this.undoStack.push(undo);
    this.recordCurrentHash();
    const afterFen = this.fen();

    return this.toMoveResult(chosen, san, beforeFen, afterFen);
  }

  public undo(): MoveResult | null {
    const last = this.undoStack.pop();
    if (!last) return null;
    const afterFen = this.fen();
    this.unrecordCurrentHash();
    revertInternalMove(this.state, last);
    return this.toMoveResult(last.move, last.san, last.beforeFen, afterFen);
  }

  public history(options: { verbose: true }): MoveResult[];
  public history(options?: { verbose?: false }): string[];
  public history(options?: { verbose?: boolean }): string[] | MoveResult[] {
    if (!options?.verbose) {
      return this.undoStack.map((u) => u.san);
    }
    const results: MoveResult[] = [];
    for (let i = 0; i < this.undoStack.length; i++) {
      const u = this.undoStack[i];
      if (!u) continue;
      const next = this.undoStack[i + 1];
      const afterFen = next ? next.beforeFen : this.fen();
      results.push(this.toMoveResult(u.move, u.san, u.beforeFen, afterFen));
    }
    return results;
  }

  public isCheckmate(): boolean {
    return this.inCheck() && generateLegalMoves(this.state).length === 0;
  }

  public isStalemate(): boolean {
    return !this.inCheck() && generateLegalMoves(this.state).length === 0;
  }

  public isThreefoldRepetition(): boolean {
    return (this.hashCounts.get(this.state.hash) ?? 0) >= 3;
  }

  public isFiftyMoveDraw(): boolean {
    return this.state.halfMoves >= 100;
  }

  public isInsufficientMaterial(): boolean {
    const counts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    const bishopColors: ('light' | 'dark')[] = [];

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = make0x88(row, col);
        const p = this.state.board[sq];
        if (!p) continue;
        counts[p.type]++;
        if (p.type === 'b') {
          bishopColors.push(squareColor(index0x88ToSquare(sq)));
        }
      }
    }

    if (counts.p > 0 || counts.r > 0 || counts.q > 0) return false;
    if (counts.n === 0 && counts.b === 0) return true; // K vs K
    if (counts.n === 1 && counts.b === 0) return true; // K+N vs K
    if (counts.n === 0 && counts.b === 1) return true; // K+B vs K
    if (counts.n === 0 && bishopColors.length >= 2) {
      return bishopColors.every((c) => c === bishopColors[0]); // Same-color bishops only
    }
    return false;
  }

  public isDraw(): boolean {
    return (
      this.isStalemate() ||
      this.isInsufficientMaterial() ||
      this.isFiftyMoveDraw() ||
      this.isThreefoldRepetition()
    );
  }

  public isGameOver(): boolean {
    return this.isCheckmate() || this.isDraw();
  }

  public setHeader(key: string, value: string): void {
    this.headers[key] = value;
  }

  public header(): Record<string, string> {
    return { ...this.headers };
  }

  public pgn(): string {
    const result = this.isCheckmate()
      ? this.state.turn === 'w'
        ? '0-1'
        : '1-0'
      : this.isDraw()
      ? '1/2-1/2'
      : this.headers.Result ?? '*';
    return formatPgnText(this.headers, this.history(), result, this.commentsByPly);
  }

  public loadPgn(rawPgn: string): PgnMoveMeta[] {
    const parsed = parsePgnText(rawPgn);
    this.headers = { ...parsed.headers };
    const startFen = parsed.headers.FEN ?? DEFAULT_FEN;
    this.load(startFen);

    for (let i = 0; i < parsed.moves.length; i++) {
      const meta = parsed.moves[i];
      if (!meta) continue;
      this.move(meta.san);
      if (meta.comments.length > 0) {
        this.commentsByPly[i + 1] = meta.comments.join(' ');
      }
    }

    return parsed.moves;
  }

  public perft(depth: number): number {
    return perft(this.state, depth);
  }

  public materialBalance(): { white: number; black: number; diff: number } {
    const values: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let white = 0;
    let black = 0;
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const p = this.state.board[make0x88(row, col)];
        if (!p) continue;
        if (p.color === 'w') white += values[p.type];
        else black += values[p.type];
      }
    }
    return { white, black, diff: white - black };
  }

  public ascii(): string {
    const symbols: Record<Color, Record<PieceType, string>> = {
      w: { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' },
      b: { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' },
    };
    const rows: string[] = ['  +------------------------+'];
    for (let row = 0; row < 8; row++) {
      let line = `${String(8 - row)} |`;
      for (let col = 0; col < 8; col++) {
        const p = this.state.board[make0x88(row, col)];
        line += ` ${p ? symbols[p.color][p.type] : '.'} `;
      }
      rows.push(`${line}|`);
    }
    rows.push('  +------------------------+');
    rows.push('    a  b  c  d  e  f  g  h');
    return rows.join('\n');
  }
}

export { ChessGame as Chess };
