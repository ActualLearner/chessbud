export type Color = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type FileChar = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
export type RankChar = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';

export type Square = `${FileChar}${RankChar}`;

export interface Piece {
  type: PieceType;
  color: Color;
}

export interface BoardCell {
  square: Square;
  type: PieceType;
  color: Color;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface InternalMove {
  from: number; // 0x88 index
  to: number; // 0x88 index
  piece: PieceType;
  color: Color;
  captured?: PieceType;
  promotion?: PromotionPiece;
  isEnPassant?: boolean;
  isCastleKing?: boolean;
  isCastleQueen?: boolean;
  isBigPawn?: boolean;
}

export interface MoveResult {
  color: Color;
  from: Square;
  to: Square;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PromotionPiece;
  flags: string;
  san: string;
  lan: string;
  before: string;
  after: string;
}

export type MoveInput =
  | string
  | {
      from: string;
      to: string;
      promotion?: string | undefined;
    };

export interface BoardState {
  board: (Piece | null)[]; // 128-length 0x88 array
  turn: Color;
  castling: CastlingRights;
  epSquare: number; // -1 when none, else 0x88 index
  halfMoves: number;
  fullMoves: number;
  kings: { w: number; b: number };
  hash: bigint;
}

export interface UndoRecord {
  move: InternalMove;
  castling: CastlingRights;
  epSquare: number;
  halfMoves: number;
  fullMoves: number;
  kings: { w: number; b: number };
  capturedSquare: number;
  capturedPiece: Piece | null;
  hash: bigint;
  san: string;
  beforeFen: string;
}

export interface PgnMoveMeta {
  moveNumber: number;
  san: string;
  comments: string[];
  nags: string[];
  clockSeconds?: number;
  evalCp?: number;
}

export interface ParsedPgn {
  headers: Record<string, string>;
  moves: PgnMoveMeta[];
  result: string;
}
