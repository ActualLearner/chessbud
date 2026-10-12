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
});
