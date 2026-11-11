import { describe, expect, it } from 'vitest';
import { premoveTargets, resolvePremove } from './premove';
import { DEFAULT_FEN } from './fen';

const sorted = (xs: string[]) => [...xs].sort();

describe('premoveTargets', () => {
  it('lets a starting pawn premove one or two squares and diagonally', () => {
    // Black to move; white premoves.
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(sorted(premoveTargets(fen, 'd2', 'w'))).toEqual(['c3', 'd3', 'd4', 'e3']);
  });

  it('stops sliders at own pieces but passes through enemy pieces', () => {
    const fen = '4k3/8/8/3p4/8/8/8/R2QK3 b - - 0 1';
    const targets = premoveTargets(fen, 'd1', 'w');
    expect(targets).toContain('d5');
    expect(targets).toContain('d8');
    expect(targets).not.toContain('a1');
    expect(targets).not.toContain('e1');
    expect(targets).toContain('b1');
  });

  it('includes castling squares when the king and rights allow it', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1';
    const targets = premoveTargets(fen, 'e1', 'w');
    expect(targets).toContain('g1');
    expect(targets).toContain('c1');

    const noRights = premoveTargets('r3k2r/8/8/8/8/8/8/R3K2R b kq - 0 1', 'e1', 'w');
    expect(noRights).not.toContain('g1');
  });

  it('returns nothing for empty squares or opponent pieces', () => {
    expect(premoveTargets(DEFAULT_FEN, 'e4', 'w')).toEqual([]);
    expect(premoveTargets(DEFAULT_FEN, 'e7', 'w')).toEqual([]);
  });

  it('returns nothing for an unparsable FEN', () => {
    expect(premoveTargets('not a fen', 'e2', 'w')).toEqual([]);
  });
});

describe('resolvePremove', () => {
  it('plays the premove when it is legal', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(resolvePremove(fen, { from: 'g1', to: 'f3' })).toBe('Nf3');
  });

  it('drops a premove that became illegal', () => {
    // The pawn on e5 was not captured onto d5, so exd5 is impossible.
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(resolvePremove(fen, { from: 'e4', to: 'd5' })).toBeNull();
  });

  it('auto-queens a premoved promotion by default', () => {
    expect(resolvePremove('7k/3P4/8/8/8/8/8/4K3 w - - 0 1', { from: 'd7', to: 'd8' })).toBe('d8=Q+');
  });

  it('rejects premoves when it is not that side to move', () => {
    expect(resolvePremove(DEFAULT_FEN, { from: 'e7', to: 'e5' })).toBeNull();
  });
});
