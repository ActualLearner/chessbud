import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { Zap, ShieldAlert, Sparkles, Filter, Loader2, ArrowRight } from "./UI/Icons";
import { AnalyticsCharts } from "./AnalyticsCharts";
import { formatOpeningText } from "../utils/openings";

type DataSourcePublic = components["schemas"]["DataSourcePublic"];

interface InsightsViewProps {
  sources: DataSourcePublic[];
}

export function InsightsView({ sources }: InsightsViewProps) {
  const navigate = useNavigate();
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [launchingFocus, setLaunchingFocus] = useState<string | null>(null);

  const isAllSelected =
    selectedSourceIds.length === 0 || selectedSourceIds.length === sources.length;
  const sourcesQueryParam = isAllSelected ? null : selectedSourceIds.join(",");

  const { data: insights, isLoading, error } = useQuery({
    queryKey: ["insights", sourcesQueryParam],
    queryFn: async () => {
      const res = await api.GET("/api/profile/insights", {
        params: {
          query: {
            sources: sourcesQueryParam,
          },
        },
      });
      return res.data ?? null;
    },
  });

  const handleSourceToggle = (sourceId: string) => {
    setSelectedSourceIds((prev) => {
      const current = prev.length === 0 ? sources.map((s) => s.id) : prev;
      if (current.includes(sourceId)) {
        return current.filter((id) => id !== sourceId);
      } else {
        return [...current, sourceId];
      }
    });
  };

  const handleSparWeakness = async (focusArea: string) => {
    try {
      setLaunchingFocus(focusArea);
      const res = await api.POST("/api/sparring/sessions", {
        body: {
          mode: "weakness_targeting",
          focus_area: focusArea,
          pre_game_prompt: `Focus area: ${focusArea}`,
          relative_difficulty: 0,
          mid_game_prompting_enabled: true,
          player_color: "white",
        },
      });
      if (res.data?.session_id) {
        void navigate(`/sparring/${res.data.session_id}`);
      } else {
        void navigate(`/sparring?mode=weakness_targeting&focus=${encodeURIComponent(focusArea)}`);
      }
    } catch {
      void navigate(`/sparring?mode=weakness_targeting&focus=${encodeURIComponent(focusArea)}`);
    } finally {
      setLaunchingFocus(null);
    }
  };

  const handleTestStrength = async (focusArea: string) => {
    try {
      setLaunchingFocus(focusArea);
      const res = await api.POST("/api/sparring/sessions", {
        body: {
          mode: "strength_testing",
          focus_area: focusArea,
          pre_game_prompt: `Focus area: ${focusArea}`,
          relative_difficulty: 0,
          mid_game_prompting_enabled: true,
          player_color: "white",
        },
      });
      if (res.data?.session_id) {
        void navigate(`/sparring/${res.data.session_id}`);
      } else {
        void navigate(`/sparring?mode=strength_testing&focus=${encodeURIComponent(focusArea)}`);
      }
    } catch {
      void navigate(`/sparring?mode=strength_testing&focus=${encodeURIComponent(focusArea)}`);
    } finally {
      setLaunchingFocus(null);
    }
  };

  const getConfidenceBadgeColor = (conf: string) => {
    switch (conf.toLowerCase()) {
      case "high":
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
      case "moderate":
        return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      default:
        return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    }
  };

  return (
    <section className="mt-8 space-y-6 insights-section" aria-label="Player Insights">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4 insights-header">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            Insights & Analysis
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Machine intelligence profiling derived from your real competitive games
          </p>
        </div>
        {insights && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${getConfidenceBadgeColor(
              insights.confidence_score
            )} confidence-badge confidence-${insights.confidence_score.toLowerCase()}`}
            data-testid="confidence-badge"
          >
            Confidence: {insights.confidence_score}
          </span>
        )}
      </div>

      {sources.length > 1 && (
        <details className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition-colors insights-source-filter">
          <summary className="cursor-pointer text-xs font-semibold text-slate-300 hover:text-amber-400 flex items-center gap-2">
            <Filter className="w-3.5 h-3.5" />
            Filter Data Sources
          </summary>
          <div className="mt-3 flex flex-wrap gap-4 filter-options">
            {sources.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer filter-checkbox"
              >
                <input
                  type="checkbox"
                  checked={selectedSourceIds.length === 0 || selectedSourceIds.includes(s.id)}
                  onChange={() => {
                    handleSourceToggle(s.id);
                  }}
                  className="rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-amber-500/20"
                />
                <span>
                  {s.type === "chessdotcom" ? "Chess.com" : "Lichess"} ({s.username})
                </span>
              </label>
            ))}
          </div>
        </details>
      )}

      {isLoading && (
        <div className="flex items-center gap-3 p-8 justify-center text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
          <p className="text-sm">Analyzing games and generating insights...</p>
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs error-message">
          Failed to load insights.
        </div>
      )}

      {insights && (
        <>
          {insights.confidence_score === "Low" && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-3 low-confidence-notice"
              data-testid="low-confidence-notice"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <strong>Low confidence:</strong> fewer than 20 games analyzed (
                {insights.total_games} analyzed). Connect more accounts or import more games
                for higher accuracy.
              </div>
            </div>
          )}

          {insights.suggestions.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 director-suggestions">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-3 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                Director's Practice Suggestions
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                {insights.suggestions.map((sugg, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-400 mt-0.5">•</span>
                    <span>{sugg}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <AnalyticsCharts
            estimatedElo={insights.estimated_elo}
            winCount={insights.win_count}
            lossCount={insights.loss_count}
            drawCount={insights.draw_count}
            openingBreakdown={insights.opening_breakdown}
            phaseStats={insights.phase_stats}
            endgameSubtypes={insights.endgame_subtypes}
            tacticalMotifs={insights.tactical_motifs}
            timeControls={insights.time_controls}
            habits={insights.habits}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 matrix-grid">
            {/* Strengths */}
            <div className="rounded-2xl border border-emerald-950/60 bg-gradient-to-b from-emerald-950/20 to-slate-900/60 p-5 space-y-4 matrix-column strengths-column">
              <div className="flex items-center gap-2 text-emerald-400 pb-2 border-b border-emerald-900/40">
                <Zap className="w-4 h-4" />
                <h3 className="text-sm font-bold tracking-tight">Strengths</h3>
              </div>

              {insights.strengths.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 empty-notice">
                  No clear strengths identified yet.
                </p>
              ) : (
                <div className="space-y-3 insights-list">
                  {insights.strengths.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-emerald-900/30 bg-slate-900/80 p-4 space-y-2 hover:border-emerald-700/50 transition-colors insight-card strength-card"
                    >
                      <div className="flex items-center justify-between gap-2 card-header">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 category-badge">
                          {item.category === "openings" ? "Opening Repertoire" : item.category.replace("_", " ")}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-300/80 metric">{item.metric}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-100">{formatOpeningText(item.title)}</h4>
                      <p className="text-xs text-slate-300 leading-relaxed description">{formatOpeningText(item.description)}</p>
                      <button
                        type="button"
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm disabled:opacity-50 transition btn-action btn-strength"
                        disabled={launchingFocus === item.focus_area}
                        onClick={() => {
                          void handleTestStrength(item.focus_area);
                        }}
                      >
                        <span>{launchingFocus === item.focus_area ? "Launching..." : "Test This Strength"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Weaknesses */}
            <div className="rounded-2xl border border-rose-950/60 bg-gradient-to-b from-rose-950/20 to-slate-900/60 p-5 space-y-4 matrix-column weaknesses-column">
              <div className="flex items-center gap-2 text-rose-400 pb-2 border-b border-rose-900/40">
                <ShieldAlert className="w-4 h-4" />
                <h3 className="text-sm font-bold tracking-tight">Weaknesses</h3>
              </div>

              {insights.weaknesses.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 empty-notice">
                  No clear weaknesses identified yet.
                </p>
              ) : (
                <div className="space-y-3 insights-list">
                  {insights.weaknesses.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-rose-900/30 bg-slate-900/80 p-4 space-y-2 hover:border-rose-700/50 transition-colors insight-card weakness-card"
                    >
                      <div className="flex items-center justify-between gap-2 card-header">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/25 category-badge">
                          {item.category === "openings" ? "Opening Repertoire" : item.category.replace("_", " ")}
                        </span>
                        <span className="text-[11px] font-mono text-rose-300/80 metric">{item.metric}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-100">{formatOpeningText(item.title)}</h4>
                      <p className="text-xs text-slate-300 leading-relaxed description">{formatOpeningText(item.description)}</p>
                      <button
                        type="button"
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-sm disabled:opacity-50 transition btn-action btn-weakness"
                        disabled={launchingFocus === item.focus_area}
                        onClick={() => {
                          handleTestWeakness(item.focus_area);
                        }}
                      >
                        <span>{launchingFocus === item.focus_area ? "Launching..." : "Spar Against This Weakness"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );

  function handleTestWeakness(focusArea: string) {
    void handleSparWeakness(focusArea);
  }
}
