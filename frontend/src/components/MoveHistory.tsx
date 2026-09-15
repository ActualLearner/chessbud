import React, { useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCcw, Copy, Check } from 'lucide-react';
import { Button } from './UI/Button';

interface MoveHistoryProps {
  moves: string[]; // List of SAN moves (ply list: ['e4', 'e5', 'Nf3', ...])
  currentPly: number;
  onSelectPly: (ply: number) => void;
  onFlipBoard?: () => void;
  pgnText?: string;
}

export const MoveHistory: React.FC<MoveHistoryProps> = ({
  moves,
  currentPly,
  onSelectPly,
  onFlipBoard,
  pgnText,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = React.useState(false);

  // Group moves into pairs (1. White Black, 2. White Black)
  const movePairs = React.useMemo(() => {
    const pairs: { moveNum: number; white: { san: string; ply: number }; black?: { san: string; ply: number } }[] = [];
    for (let i = 0; i < moves.length; i += 2) {
      const moveNum = Math.floor(i / 2) + 1;
      const whiteMove = moves[i];
      if (!whiteMove) continue;

      const pair: { moveNum: number; white: { san: string; ply: number }; black?: { san: string; ply: number } } = {
        moveNum,
        white: { san: whiteMove, ply: i + 1 },
      };

      const blackMove = moves[i + 1];
      if (blackMove) {
        pair.black = { san: blackMove, ply: i + 2 };
      }
      pairs.push(pair);
    }
    return pairs;
  }, [moves]);

  // Scroll to bottom on new move
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [moves.length]);

  const handleCopyPgn = () => {
    const textToCopy = pgnText || moves.join(' ');
    void navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => { setCopied(false); }, 2000);
  };

  return (
    <div className="flex flex-col h-full bg-background-card border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/80 bg-background-subtle">
        <div className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-300">
          Notation History
        </div>
        <div className="flex items-center gap-1">
          {onFlipBoard && (
            <button
              onClick={onFlipBoard}
              className="p-1 text-slate-400 hover:text-slate-200 hover:bg-background-elevated rounded transition-colors"
              title="Flip Board"
              aria-label="Flip Board"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={handleCopyPgn}
            className="p-1 text-slate-400 hover:text-slate-200 hover:bg-background-elevated rounded transition-colors"
            title="Copy PGN"
            aria-label="Copy PGN"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Move List */}
      <div ref={containerRef} className="flex-1 overflow-y-auto p-2 font-mono text-xs divide-y divide-border/20">
        {movePairs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-500 italic">
            No moves played yet
          </div>
        ) : (
          movePairs.map((pair) => (
            <div key={pair.moveNum} className="grid grid-cols-[36px_1fr_1fr] items-center py-1 px-1.5 hover:bg-background-elevated/30 rounded">
              <span className="text-slate-500 select-none">{pair.moveNum}.</span>
              <button
                onClick={() => { onSelectPly(pair.white.ply); }}
                className={`text-left px-2 py-0.5 rounded transition-colors ${
                  currentPly === pair.white.ply
                    ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                    : 'text-slate-200 hover:bg-background-hover'
                }`}
              >
                {pair.white.san}
              </button>
              {(() => {
                const blackMove = pair.black;
                if (!blackMove) {
                  return <span className="text-slate-600 px-2 py-0.5">-</span>;
                }
                return (
                  <button
                    onClick={() => { onSelectPly(blackMove.ply); }}
                    className={`text-left px-2 py-0.5 rounded transition-colors ${
                      currentPly === blackMove.ply
                        ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                        : 'text-slate-200 hover:bg-background-hover'
                    }`}
                  >
                    {blackMove.san}
                  </button>
                );
              })()}
            </div>
          ))
        )}
      </div>

      {/* Navigation Controls */}
      <div className="flex items-center justify-center gap-1 p-2 border-t border-border/80 bg-background-subtle">
        <Button
          size="sm"
          variant="ghost"
          disabled={currentPly <= 0}
          onClick={() => { onSelectPly(0); }}
          title="Beginning"
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={currentPly <= 0}
          onClick={() => { onSelectPly(Math.max(0, currentPly - 1)); }}
          title="Previous"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </Button>
        <span className="text-[11px] font-mono text-slate-400 px-2 select-none">
          {currentPly} / {moves.length}
        </span>
        <Button
          size="sm"
          variant="ghost"
          disabled={currentPly >= moves.length}
          onClick={() => { onSelectPly(Math.min(moves.length, currentPly + 1)); }}
          title="Next"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={currentPly >= moves.length}
          onClick={() => { onSelectPly(moves.length); }}
          title="Current"
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
};
