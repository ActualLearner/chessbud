import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, Shield } from 'lucide-react';

interface Props {
  level: string;
  totalGames?: number;
  showExplanation?: boolean;
}

export const ConfidenceBadge: React.FC<Props> = ({ level, totalGames, showExplanation = false }) => {
  const [openTooltip, setOpenTooltip] = useState(false);
  const normalizedLevel = (level || 'Low').toLowerCase();

  const config = {
    low: {
      label: 'Low Confidence',
      variant: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
      icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />,
      range: '< 20 games',
      description:
        'Insights are preliminary estimates based on a small sample size. Connect additional accounts or play more matches to reach 20+ games for high statistical precision.',
    },
    moderate: {
      label: 'Moderate Confidence',
      variant: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      icon: <Shield className="w-3.5 h-3.5 text-amber-400" />,
      range: '20–60 games',
      description:
        'Sufficient sample size to identify consistent recurring tactical patterns and opening preferences. Confidence increases further past 60 games.',
    },
    high: {
      label: 'High Confidence',
      variant: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />,
      range: '60+ games',
      description:
        'Robust, high-trust statistical baseline. Recurring weaknesses and tactical blind spots have been rigorously identified.',
    },
  }[normalizedLevel === 'high' ? 'high' : normalizedLevel === 'moderate' ? 'moderate' : 'low'];

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => { setOpenTooltip(!openTooltip); }}
        onMouseEnter={() => { setOpenTooltip(true); }}
        onMouseLeave={() => { setOpenTooltip(false); }}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium border transition-colors cursor-help ${config.variant}`}
      >
        {config.icon}
        <span>{config.label}</span>
        {totalGames !== undefined && <span className="opacity-70">({totalGames} games)</span>}
      </button>

      {/* Tooltip explanation */}
      {(openTooltip || showExplanation) && (
        <div className="absolute top-full left-0 mt-2 w-72 p-3 bg-[#181d28] border border-border-strong rounded-lg shadow-xl text-xs text-slate-300 z-50 animate-slide-up">
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-border/80 font-mono font-semibold text-slate-200">
            <span>Confidence: {config.label}</span>
            <span className="text-[11px] text-slate-400">{config.range}</span>
          </div>
          <p className="leading-relaxed text-slate-300">{config.description}</p>
        </div>
      )}
    </div>
  );
};
