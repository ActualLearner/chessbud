import React, { useState } from 'react';
import { Bot, Send, Sparkles, Info } from 'lucide-react';
import { Button } from './UI/Button';
import { Badge } from './UI/Badge';
import { SparringSession } from '../types/api';

interface DirectorBannerProps {
  session: SparringSession | null;
  onSendMidgamePrompt: (text: string) => void;
  promptStatus: string | null;
  sendingPrompt: boolean;
}

export const DirectorBanner: React.FC<DirectorBannerProps> = ({
  session,
  onSendMidgamePrompt,
  promptStatus,
  sendingPrompt,
}) => {
  const [promptText, setPromptText] = useState('');

  const handleSubmitPrompt = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!promptText.trim() || sendingPrompt) return;
    onSendMidgamePrompt(promptText.trim());
    setPromptText('');
  };

  if (!session) return null;

  const modeBadge = {
    freeform: { label: 'Freeform Sparring', variant: 'slate' as const },
    opening_drill: { label: 'Opening Drill', variant: 'blue' as const },
    weakness_targeting: { label: 'Weakness Targeting', variant: 'amber' as const },
    strength_testing: { label: 'Strength Testing', variant: 'emerald' as const },
    opponent_informed: { label: 'Opponent-Informed (Ghost)', variant: 'purple' as const },
  }[session.mode];

  const formatDifficulty = (diff: number) => {
    if (diff === 0) return 'Match (+0 Elo)';
    return diff > 0 ? `+${String(diff)} Elo (Challenge)` : `${String(diff)} Elo (Comfortable)`;
  };

  return (
    <div className="bg-background-card border border-border rounded-lg p-4 space-y-3">
      {/* Top row: Opponent Identity & Difficulty */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-100 text-sm">
                {session.mode === 'opponent_informed' && session.scouted_username
                  ? `Ghost Bot: ${session.scouted_username}`
                  : 'ChessBud Director AI'}
              </span>
              <Badge variant={modeBadge.variant} size="sm">
                {modeBadge.label}
              </Badge>
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5 font-mono">
              <span>{formatDifficulty(session.relative_difficulty)}</span>
              {session.opening_name && (
                <>
                  <span>•</span>
                  <span className="text-slate-300 font-sans">
                    {session.opening_eco}: {session.opening_name}
                  </span>
                </>
              )}
              {session.focus_area && (
                <>
                  <span>•</span>
                  <span className="text-amber-400 font-sans">Focus: {session.focus_area}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Pre-game prompt tag if present */}
        {session.pre_game_prompt && (
          <div className="text-xs text-slate-400 bg-background-subtle border border-border px-2.5 py-1 rounded-md max-w-xs truncate">
            <span className="text-slate-500 font-mono">Brief:</span> "{session.pre_game_prompt}"
          </div>
        )}
      </div>

      {/* Mid-Game Prompting bar */}
      <div>
        {session.mid_game_prompting_enabled ? (
          <form onSubmit={handleSubmitPrompt} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={promptText}
                onChange={(e) => { setPromptText(e.target.value); }}
                placeholder="Direct AI mid-game (e.g. 'pressure my queenside', 'look for bishop sacrifice')..."
                className="w-full bg-background-elevated border border-border focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-md px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 outline-none transition-all"
              />
              <Sparkles className="w-3.5 h-3.5 text-emerald-400/60 absolute right-3 top-2.5 pointer-events-none" />
            </div>
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              loading={sendingPrompt}
              disabled={!promptText.trim() || sendingPrompt}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Send Instruction
            </Button>
          </form>
        ) : (
          <div className="flex items-center gap-2 p-2 rounded bg-background-subtle/70 border border-border/60 text-slate-400 text-xs">
            <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>
              Mid-game prompting is disabled for this session to maintain opening fidelity.
            </span>
          </div>
        )}

        {/* Prompt status feedback */}
        {promptStatus && (
          <div className="mt-2 text-xs font-mono text-emerald-400 flex items-center gap-1.5 animate-fade-in">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>{promptStatus}</span>
          </div>
        )}
      </div>
    </div>
  );
};
