import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";

type DataSourcePublic = components["schemas"]["DataSourcePublic"];

interface InsightsViewProps {
  sources: DataSourcePublic[];
}

export function InsightsView({ sources }: InsightsViewProps) {
  const navigate = useNavigate();
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);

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

  const handleSparWeakness = (focusArea: string) => {
    void navigate(`/sparring?mode=Weakness+Targeting&focus=${encodeURIComponent(focusArea)}`);
  };

  const handleTestStrength = (focusArea: string) => {
    void navigate(`/sparring?mode=Strength+Testing&focus=${encodeURIComponent(focusArea)}`);
  };

  return (
    <section className="insights-section" aria-label="Player Insights">
      <div className="insights-header">
        <h2>Insights & Analysis</h2>
        {insights && (
          <span
            className={`confidence-badge confidence-${insights.confidence_score.toLowerCase()}`}
            data-testid="confidence-badge"
          >
            Confidence: {insights.confidence_score}
          </span>
        )}
      </div>

      {sources.length > 1 && (
        <details className="insights-source-filter">
          <summary>Filter Data Sources</summary>
          <div className="filter-options">
            {sources.map((s) => (
              <label key={s.id} className="filter-checkbox">
                <input
                  type="checkbox"
                  checked={
                    selectedSourceIds.length === 0 || selectedSourceIds.includes(s.id)
                  }
                  onChange={() => {
                    handleSourceToggle(s.id);
                  }}
                />
                {s.type === "chessdotcom" ? "Chess.com" : "Lichess"} ({s.username})
              </label>
            ))}
          </div>
        </details>
      )}

      {isLoading && <p>Analyzing games and generating insights...</p>}
      {error && <p className="error-message">Failed to load insights.</p>}

      {insights && (
        <>
          {insights.confidence_score === "Low" && (
            <div
              role="alert"
              className="low-confidence-notice"
              data-testid="low-confidence-notice"
            >
              <strong>Low confidence:</strong> fewer than 20 games analyzed (
              {insights.total_games} analyzed). Connect more accounts or import more games
              for higher accuracy.
            </div>
          )}

          {insights.suggestions.length > 0 && (
            <div className="director-suggestions">
              <h3>Director's Practice Suggestions</h3>
              <ul>
                {insights.suggestions.map((sugg, i) => (
                  <li key={i}>{sugg}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="matrix-grid">
            <div className="matrix-column strengths-column">
              <h3>Strengths</h3>
              {insights.strengths.length === 0 ? (
                <p className="empty-notice">No clear strengths identified yet.</p>
              ) : (
                <div className="insights-list">
                  {insights.strengths.map((item) => (
                    <article key={item.id} className="insight-card strength-card">
                      <div className="card-header">
                        <span className="category-badge">{item.category}</span>
                        <h4>{item.title}</h4>
                      </div>
                      <p className="metric">{item.metric}</p>
                      <p className="description">{item.description}</p>
                      <button
                        type="button"
                        className="btn-action btn-strength"
                        onClick={() => {
                          handleTestStrength(item.focus_area);
                        }}
                      >
                        Test This Strength
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="matrix-column weaknesses-column">
              <h3>Weaknesses</h3>
              {insights.weaknesses.length === 0 ? (
                <p className="empty-notice">No clear weaknesses identified yet.</p>
              ) : (
                <div className="insights-list">
                  {insights.weaknesses.map((item) => (
                    <article key={item.id} className="insight-card weakness-card">
                      <div className="card-header">
                        <span className="category-badge">{item.category}</span>
                        <h4>{item.title}</h4>
                      </div>
                      <p className="metric">{item.metric}</p>
                      <p className="description">{item.description}</p>
                      <button
                        type="button"
                        className="btn-action btn-weakness"
                        onClick={() => {
                          handleSparWeakness(item.focus_area);
                        }}
                      >
                        Spar Against This Weakness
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
}
