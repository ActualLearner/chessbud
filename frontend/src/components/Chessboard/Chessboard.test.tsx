import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import { Chessboard } from './Chessboard';
import { DEFAULT_FEN } from '../../chess';

describe('Custom Chessboard Component', () => {
  it('supports click-to-move and emits MovePayload with SAN', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();

    const { container } = render(<Chessboard fen={DEFAULT_FEN} onMove={onMove} />);

    const e2 = container.querySelector('[data-square="e2"]') as HTMLElement;
    const e4 = container.querySelector('[data-square="e4"]') as HTMLElement;
    expect(e2).toBeTruthy();
    expect(e4).toBeTruthy();

    await user.click(e2);
    await user.click(e4);

    expect(onMove).toHaveBeenCalledWith({
      from: 'e2',
      to: 'e4',
      san: 'e4',
    });
  });

  it('opens pawn promotion picker and allows underpromotion', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const fen = '4k3/3P4/8/8/8/8/8/4K3 w - - 0 1';

    const { container } = render(<Chessboard fen={fen} onMove={onMove} />);

    await user.click(container.querySelector('[data-square="d7"]') as HTMLElement);
    await user.click(container.querySelector('[data-square="d8"]') as HTMLElement);

    expect(screen.getByRole('dialog', { name: /Promote pawn/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Promote to n' }));

    expect(onMove).toHaveBeenCalledWith({
      from: 'd7',
      to: 'd8',
      promotion: 'n',
      san: 'd8=N',
    });
  });

  it('prevents moves when disabled', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();

    const { container } = render(<Chessboard fen={DEFAULT_FEN} disabled onMove={onMove} />);
    await user.click(container.querySelector('[data-square="e2"]') as HTMLElement);
    await user.click(container.querySelector('[data-square="e4"]') as HTMLElement);

    expect(onMove).not.toHaveBeenCalled();
  });

  it('renders orientation flipped for Black and renders hint arrows', () => {
    const { container } = render(
      <Chessboard
        fen={DEFAULT_FEN}
        orientation="black"
        hintArrow={{ from: 'e2', to: 'e4' }}
        onMove={vi.fn()}
      />
    );

    const squares = container.querySelectorAll('[data-square]');
    expect(squares[0]?.getAttribute('data-square')).toBe('h1');
    expect(squares[63]?.getAttribute('data-square')).toBe('a8');
    expect(container.querySelector('line')).toBeTruthy();
  });
  it('auto-promotes to a queen when autoPromotion is "q"', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const fen = '4k3/3P4/8/8/8/8/8/4K3 w - - 0 1';

    const { container } = render(<Chessboard fen={fen} onMove={onMove} autoPromotion="q" />);
    await user.click(container.querySelector('[data-square="d7"]') as HTMLElement);
    await user.click(container.querySelector('[data-square="d8"]') as HTMLElement);

    expect(screen.queryByRole('dialog', { name: /Promote pawn/i })).not.toBeInTheDocument();
    expect(onMove).toHaveBeenCalledWith({ from: 'd7', to: 'd8', promotion: 'q', san: 'd8=Q+' });
  });

  it('hides coordinates when showCoordinates is false', () => {
    const { container, rerender } = render(<Chessboard fen={DEFAULT_FEN} onMove={vi.fn()} />);
    const a1 = container.querySelector('[data-square="a1"]') as HTMLElement;
    expect(a1.textContent).toContain('a');

    rerender(<Chessboard fen={DEFAULT_FEN} onMove={vi.fn()} showCoordinates={false} />);
    const a1Hidden = container.querySelector('[data-square="a1"]') as HTMLElement;
    expect(a1Hidden.textContent).not.toContain('1');
  });

  it('hides legal move markers when showLegalMoves is false', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Chessboard fen={DEFAULT_FEN} onMove={vi.fn()} showLegalMoves={false} />
    );
    await user.click(container.querySelector('[data-square="e2"]') as HTMLElement);
    const e4 = container.querySelector('[data-square="e4"]') as HTMLElement;
    expect(e4.querySelector('.rounded-full')).toBeNull();
  });

  it('ignores clicks when only drag input is allowed', async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    const { container } = render(<Chessboard fen={DEFAULT_FEN} onMove={onMove} moveInput="drag" />);
    await user.click(container.querySelector('[data-square="e2"]') as HTMLElement);
    await user.click(container.querySelector('[data-square="e4"]') as HTMLElement);
    expect(onMove).not.toHaveBeenCalled();
  });
  describe('premoves', () => {
    // Black to move after 1.e4; the player has the white pieces.
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

    it('queues a premove while the board is disabled', async () => {
      const user = userEvent.setup();
      const onMove = vi.fn();
      const onPremove = vi.fn();
      const { container } = render(
        <Chessboard fen={fen} onMove={onMove} disabled premoveColor="w" onPremove={onPremove} />
      );

      await user.click(container.querySelector('[data-square="g1"]') as HTMLElement);
      expect(screen.getAllByTestId('premove-target').length).toBeGreaterThan(0);
      await user.click(container.querySelector('[data-square="f3"]') as HTMLElement);

      expect(onPremove).toHaveBeenCalledWith({ from: 'g1', to: 'f3' });
      expect(onMove).not.toHaveBeenCalled();
    });

    it('does not select opponent pieces for premoves', async () => {
      const user = userEvent.setup();
      const onPremove = vi.fn();
      const { container } = render(
        <Chessboard fen={fen} onMove={vi.fn()} disabled premoveColor="w" onPremove={onPremove} />
      );
      await user.click(container.querySelector('[data-square="e7"]') as HTMLElement);
      expect(screen.queryAllByTestId('premove-target')).toHaveLength(0);
    });

    it('highlights the queued premove and cancels it on an empty-square click', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();
      const { container } = render(
        <Chessboard
          fen={fen}
          onMove={vi.fn()}
          disabled
          premoveColor="w"
          premove={{ from: 'g1', to: 'f3' }}
          onPremove={vi.fn()}
          onCancelPremove={onCancel}
        />
      );
      expect(container.querySelectorAll('[data-premove="true"]')).toHaveLength(2);
      await user.click(container.querySelector('[data-square="a5"]') as HTMLElement);
      expect(onCancel).toHaveBeenCalled();
    });

    it('ignores premove input when no premove color is given', async () => {
      const user = userEvent.setup();
      const { container } = render(<Chessboard fen={fen} onMove={vi.fn()} disabled />);
      await user.click(container.querySelector('[data-square="g1"]') as HTMLElement);
      expect(screen.queryAllByTestId('premove-target')).toHaveLength(0);
    });
  });
});
