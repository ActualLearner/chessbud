import { describe, it, expect } from 'vitest';
import { Chess, DEFAULT_FEN, validateFen, parsePgnText } from './index';

describe('Self-owned TypeScript Chess Engine', () => {
  it('verifies exact Perft node counts from the starting position (depths 1..4)', () => {
    const chess = new Chess();
    expect(chess.perft(1)).toBe(20);
    expect(chess.perft(2)).toBe(400);
    expect(chess.perft(3)).toBe(8902);
    expect(chess.perft(4)).toBe(197281);
  });

  it('verifies KiwiPete position Perft (castling, en passant, promotions, pins) depths 1..3', () => {
    const kiwipete = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    const chess = new Chess(kiwipete);
    expect(chess.perft(1)).toBe(48);
    expect(chess.perft(2)).toBe(2039);
    expect(chess.perft(3)).toBe(97862);
  });

  it('verifies en passant discovered-check edge case (horizontal pin)', () => {
    // Black rook on a5, white king on h5, white pawn on e5, black pawn d7-d5: e5xd6 en passant would expose King on h5 to Ra5!
    const chess = new Chess('8/3p4/8/r3P2K/8/8/8/4k3 b - - 0 1');
    chess.move('d5');
    const legalSans = chess.moves();
    expect(legalSans).not.toContain('exd6');
  });

  it('supports castling rules and prevents castling through attacked squares', () => {
    const chess = new Chess('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1');
    // Black rook on e2 checks white king on e1 -> no castling
    expect(chess.inCheck()).toBe(true);
    expect(chess.moves()).not.toContain('O-O');
    expect(chess.moves()).not.toContain('O-O-O');

    const attackedThrough = new Chess('4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1');
    // f1 attacked by rook on f2 -> cannot castle kingside, can castle queenside
    const moves = attackedThrough.moves();
    expect(moves).not.toContain('O-O');
    expect(moves).toContain('O-O-O');
  });

  it('handles promotions (including underpromotions) and SAN disambiguation', () => {
    const promo = new Chess('8/3P4/4k3/8/8/8/8/4K3 w - - 0 1');
    const move = promo.move({ from: 'd7', to: 'd8', promotion: 'n' });
    expect(move.san).toBe('d8=N+');
    expect(promo.inCheck()).toBe(true);

    // Two knights on b1 and f1 able to move to d2
    const disambig = new Chess('4k3/8/8/8/8/8/8/RN2KN1R w - - 0 1');
    const knightMoves = disambig.moves({ square: 'b1' });
    expect(knightMoves).toContain('Nbd2');
  });

  it('detects checkmate, stalemate, insufficient material, and threefold repetition', () => {
    // Fool's mate
    const fools = new Chess();
    fools.move('f3');
    fools.move('e5');
    fools.move('g4');
    fools.move('Qh4#');
    expect(fools.isCheckmate()).toBe(true);
    expect(fools.isGameOver()).toBe(true);

    // Stalemate
    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(stalemate.isStalemate()).toBe(true);
    expect(stalemate.isDraw()).toBe(true);

    // Insufficient material (same-color light bishops: c4 and e2)
    const sameBishops = new Chess('4k3/8/8/8/2B5/8/4b3/4K3 w - - 0 1');
    expect(sameBishops.isInsufficientMaterial()).toBe(true);

    // Threefold repetition
    const rep = new Chess();
    for (let i = 0; i < 2; i++) {
      rep.move('Nf3');
      rep.move('Nf6');
      rep.move('Ng1');
      rep.move('Ng8');
    }
    expect(rep.isThreefoldRepetition()).toBe(true);
    expect(rep.isDraw()).toBe(true);
  });

  it('parses PGN with clock annotations, comments, variations, and round-trips cleanly', () => {
    const pgn = `[Event "Rated Blitz"]
[White "PlayerA"]
[Black "PlayerB"]
[Result "1-0"]

1. e4 {[%clk 0:03:00]} e5 {[%clk 0:02:58]} 2. Nf3 (2. f4 exf4) Nc6 3. Bb5 a6 1-0`;

    const parsed = parsePgnText(pgn);
    expect(parsed.headers.Event).toBe('Rated Blitz');
    expect(parsed.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(parsed.moves[0]?.clockSeconds).toBe(180);
    expect(parsed.moves[1]?.clockSeconds).toBe(178);

    const chess = new Chess();
    chess.loadPgn(pgn);
    expect(chess.history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(chess.undo()?.san).toBe('a6');
    expect(chess.history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  });

  it('validates malformed FENs safely', () => {
    expect(validateFen(DEFAULT_FEN).valid).toBe(true);
    expect(validateFen('8/8/8/8/8/8/8/8 w - - 0 1').valid).toBe(false);
    expect(validateFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e3 0 1').valid).toBe(
      false
    );
  });
});
