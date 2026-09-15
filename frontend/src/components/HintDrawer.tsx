import React from 'react';
import { Lightbulb, Lock, Sparkles, CheckCircle2 } from 'lucide-react';
import { Button } from './UI/Button';
import { WsHintMessage } from '../types/api';

interface HintDrawerProps {
  hints: WsHintMessage[];
  currentTier: number; // 0, 1, 2, 3, 4
  loading: boolean;
  onRequestHint: () => void;
  isPlayerTurn: boolean;
  onSelectMoveSquare?: (san: string) => void;
}

export const HintDrawer: React.FC<HintDrawerProps> = ({
  hints,
  currentTier,
  loading,
  onRequestHint,
  isPlayerTurn,
  onSelectMoveSquare,
}) => {
  const tierDefinitions = [
    {
      tier: 1,
      title: 'Tier 1: Chess Principle',
      subtitle: 'Rating-calibrated strategic rule of thumb',
      badge: 'Principle',
    },
    {
      tier: 2,
      title: 'Tier 2: Positional Nudge',
      subtitle: 'Where to focus without naming specific pieces',
      badge: 'Nudge',
    },
    {
      tier: 3,
      title: 'Tier 3: Tactical Threat',
      subtitle: 'Identifies the concrete board tension',
      badge: 'Tension',
    },
    {
      tier: 4,
      title: 'Tier 4: Best Move & Analysis',
      subtitle: 'Exact engine move in algebraic notation + justification',
      badge: 'Solution',
    },
  ];

  const nextTier = currentTier + 1;

  return (
    <div className="flex flex-col bg-background-card border border-border rounded-lg p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border/80">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
              4-Tier Progressive Hints
            </h4>
            <p className="text-[11px] text-slate-400">
              Escalate guidance step-by-step to train your positional intuition
            </p>
          </div>
        </div>

        {/* Status / Request Button */}
        {nextTier <= 4 && (
          <Button
            size="sm"
            variant="emerald"
            loading={loading}
            disabled={!isPlayerTurn || loading}
            onClick={onRequestHint}
            icon={<Sparkles className="w-3.5 h-3.5" />}
          >
            {currentTier === 0 ? 'Unlock Hint 1' : `Unlock Hint ${String(nextTier)}`}
          </Button>
        )}
      </div>

      {/* Hints List */}
      <div className="space-y-2.5">
        {tierDefinitions.map((def) => {
          const unlockedHint = hints.find((h) => h.tier === def.tier);
          const isUnlocked = !!unlockedHint;
          const isNext = def.tier === nextTier;

          return (
            <div
              key={def.tier}
              className={`rounded-lg border transition-all duration-200 p-3.5 ${
                isUnlocked
                  ? 'bg-[#151d28] border-emerald-500/40 shadow-sm'
                  : isNext
                  ? 'bg-background-elevated/40 border-border hover:border-border-strong'
                  : 'bg-background-subtle/40 border-border/40 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  {isUnlocked ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span
                    className={`text-xs font-semibold ${
                      isUnlocked ? 'text-emerald-300' : 'text-slate-300'
                    }`}
                  >
                    {def.title}
                  </span>
                </div>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-background-elevated border border-border text-slate-400">
                  {def.badge}
                </span>
              </div>

              {isUnlocked ? (
                <div className="mt-2 space-y-2 text-xs">
                  <p className="text-slate-200 leading-relaxed">{unlockedHint.text}</p>

                  {/* Tier 4 Special Fields */}
                  {unlockedHint.tier === 4 && (unlockedHint.move || unlockedHint.justification) && (
                    <div className="mt-2.5 p-2.5 rounded bg-[#1c2738] border border-emerald-500/30">
                      {unlockedHint.move && (
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-[11px] font-mono text-emerald-400 uppercase font-semibold">
                            Best Move:
                          </span>
                          <button
                            onClick={() => {
                              if (unlockedHint.move) {
                                onSelectMoveSquare?.(unlockedHint.move);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-mono font-bold text-xs border border-emerald-500/40 transition-colors"
                          >
                            {unlockedHint.move}
                          </button>
                        </div>
                      )}
                      {unlockedHint.justification && (
                        <p className="text-[11px] text-slate-300 leading-normal italic">
                          "{unlockedHint.justification}"
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 mt-1">{def.subtitle}</p>
              )}
            </div>
          );
        })}
      </div>

      {!isPlayerTurn && (
        <div className="text-[11px] text-slate-400 italic text-center py-1">
          Hints are available during your turn to move
        </div>
      )}
    </div>
  );
};
