import { useState, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { components } from "../api/schema";

type ScoutingPlatform = components["schemas"]["ScoutingPlatform"];

export interface RepertoireEntry {
  eco: string;
  name: string;
  count: number;
  win_rate: number;
}

export interface RepertoireData {
  white: RepertoireEntry[];
  black: RepertoireEntry[];
}

export interface WeaknessItem {
  category: string;
  title: string;
  metric: string;
  description: string;
  focus_area: string;
}

export interface HeadToHeadComparison {
  scouted_win_rate: number;
  player_win_rate: number;
  draw_rate: number;
  total_games: number;
}

export interface ScoutingReportDetail {
  scouted_username: string;
  scouted_platform: ScoutingPlatform;
  total_scouted_games: number;
  confidence_score: "low" | "moderate" | "high";
  repertoire: RepertoireData;
  weaknesses: WeaknessItem[];
  head_to_head: HeadToHeadComparison;
  matchup_summary: string;
}

export function Scouting() {
  const navigate = useNavigate();
  const usernameId = useId();
  const platformId = useId();

  const [username, setUsername] = useState("");
  const [platform, setPlatform] = useState<ScoutingPlatform>("chessdotcom");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScoutingReportDetail | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  async function handleScout(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!username.trim()) return;

    setError(null);
    setLoading(true);

    try {
      const createRes = await api.POST("/api/scouting", {
        body: {
          username: username.trim(),
          platform,
        },
      });

      if (!createRes.data || !createRes.data.report_id) {
        setError("Failed to scout opponent. Please check the username and platform.");
        setLoading(false);
        return;
      }

      const fetchedReportId = String(createRes.data.report_id);
      setReportId(fetchedReportId);

      const reportRes = await api.GET("/api/scouting/{report_id}", {
        params: {
          path: { report_id: createRes.data.report_id },
        },
      });

      if (!reportRes.data) {
        setError("Failed to retrieve generated scouting report.");
        setLoading(false);
        return;
      }

      const rawReport = reportRes.data.report as unknown as ScoutingReportDetail;
      setReport(rawReport);
    } catch {
      setError("An unexpected error occurred while scouting.");
    } finally {
      setLoading(false);
    }
  }


  return (
    <div className="scouting-page" style={{ maxWidth: 960, margin: "0 auto", padding: 24 }}>
      <header style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1>Opponent Scouting</h1>
            <p>Analyze opponent repertoires, uncover exploitable weaknesses, and prepare game plans.</p>
          </div>
          <Link to="/" className="btn-secondary" style={{ textDecoration: "none", padding: "8px 16px" }}>
            ← Back to Dashboard
          </Link>
        </div>
      </header>

      <section
        className="scouting-form-section"
        style={{
          background: "#f8f9fa",
          padding: 20,
          borderRadius: 8,
          marginBottom: 32,
          border: "1px solid #e9ecef",
        }}
      >
        <form onSubmit={(e) => { void handleScout(e); }} style={{ display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label htmlFor={usernameId} style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>
              Opponent Username
            </label>
            <input
              id={usernameId}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              placeholder="e.g. MagnusCarlsen or Hikaru"
              required
              style={{ width: "100%", padding: 10, borderRadius: 6, border: "1px solid #ccc" }}
            />
          </div>

          <div style={{ width: 160 }}>
            <label htmlFor={platformId} style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>
              Platform
            </label>
            <select
              id={platformId}
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value as ScoutingPlatform);
              }}
              style={{ width: "100%", padding: 10, borderRadius: 6, border: "1px solid #ccc" }}
            >
              <option value="chessdotcom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading || !username.trim()}
            className="btn-primary"
            style={{
              padding: "10px 24px",
              fontWeight: 600,
              borderRadius: 6,
              background: "#2563eb",
              color: "#fff",
              border: "none",
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "Scouting..." : "Scout Opponent"}
          </button>
        </form>

        {error && (
          <div role="alert" style={{ color: "#dc2626", marginTop: 12, fontWeight: 500 }}>
            {error}
          </div>
        )}
      </section>

      {report && (
        <div className="scouting-results">
          {/* Header & Confidence */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>
                Report: {report.scouted_username}{" "}
                <span style={{ fontSize: "0.85em", color: "#6b7280", fontWeight: 400 }}>
                  ({report.scouted_platform === "chessdotcom" ? "Chess.com" : "Lichess"})
                </span>
              </h2>
              <p style={{ margin: "4px 0 0", color: "#4b5563" }}>
                Analyzed {String(report.total_scouted_games)} recent games
              </p>
            </div>

            <div
              data-testid="confidence-badge"
              style={{
                padding: "6px 14px",
                borderRadius: 20,
                fontWeight: 600,
                fontSize: "0.9em",
                background:
                  report.confidence_score === "low"
                    ? "#fee2e2"
                    : report.confidence_score === "moderate"
                    ? "#fef3c7"
                    : "#dcfce7",
                color:
                  report.confidence_score === "low"
                    ? "#991b1b"
                    : report.confidence_score === "moderate"
                    ? "#92400e"
                    : "#166534",
              }}
            >
              Confidence: {report.confidence_score.toUpperCase()}
            </div>
          </div>

          {/* Low Confidence Alert */}
          {report.confidence_score === "low" && (
            <div
              role="alert"
              className="low-confidence-warning"
              style={{
                background: "#fff1f2",
                border: "1px solid #fecdd3",
                color: "#9f1239",
                padding: "12px 16px",
                borderRadius: 8,
                marginBottom: 20,
              }}
            >
              <strong>Low Confidence Warning:</strong> Fewer than 20 games were found for {report.scouted_username}.
              Opening repertoire and tactical weakness assessments may be incomplete or inaccurate.
            </div>
          )}

          {/* Matchup Summary */}
          <section
            className="matchup-summary"
            style={{
              background: "#eff6ff",
              borderLeft: "4px solid #3b82f6",
              padding: 16,
              borderRadius: "0 8px 8px 0",
              marginBottom: 24,
            }}
          >
            <h3 style={{ margin: "0 0 8px", color: "#1e40af" }}>Director Matchup Strategy</h3>
            <p style={{ margin: 0, lineHeight: 1.5, color: "#1e3a8a" }}>{report.matchup_summary}</p>
          </section>

          {/* Sparring CTAs */}
          <div
            className="scouting-ctas"
            style={{
              display: "flex",
              gap: 16,
              marginBottom: 32,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                void navigate(
                  `/sparring?mode=opponent_informed&scouting_report_id=${encodeURIComponent(reportId ?? "")}&opponent_submode=against_weaknesses`,
                );
              }}
              style={{
                flex: 1,
                minWidth: 240,
                padding: "12px 20px",
                background: "#059669",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Spar Against Their Weaknesses →
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                void navigate(
                  `/sparring?mode=opponent_informed&scouting_report_id=${encodeURIComponent(reportId ?? "")}&opponent_submode=against_strengths`,
                );
              }}
              style={{
                flex: 1,
                minWidth: 240,
                padding: "12px 20px",
                background: "#4f46e5",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Practice Against Their Strengths →
            </button>
          </div>

          {/* Repertoire Breakdown */}
          <section style={{ marginBottom: 32 }}>
            <h3>Preferred Repertoire</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
              {/* White */}
              <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: 16 }}>
                <h4 style={{ margin: "0 0 12px", borderBottom: "2px solid #e5e7eb", paddingBottom: 6 }}>
                  As White ({report.repertoire.white.length} lines)
                </h4>
                {report.repertoire.white.length === 0 ? (
                  <p style={{ color: "#6b7280" }}>No games as White recorded.</p>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9em" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "#6b7280", borderBottom: "1px solid #e5e7eb" }}>
                        <th style={{ padding: "6px 4px" }}>ECO</th>
                        <th style={{ padding: "6px 4px" }}>Opening</th>
                        <th style={{ padding: "6px 4px" }}>Games</th>
                        <th style={{ padding: "6px 4px" }}>Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.repertoire.white.map((entry) => (
                        <tr key={entry.eco + entry.name} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "8px 4px", fontWeight: 600 }}>{entry.eco}</td>
                          <td style={{ padding: "8px 4px" }}>{entry.name}</td>
                          <td style={{ padding: "8px 4px" }}>{String(entry.count)}</td>
                          <td style={{ padding: "8px 4px" }}>{String(entry.win_rate)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Black */}
              <div style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: 16 }}>
                <h4 style={{ margin: "0 0 12px", borderBottom: "2px solid #e5e7eb", paddingBottom: 6 }}>
                  As Black ({report.repertoire.black.length} lines)
                </h4>
                {report.repertoire.black.length === 0 ? (
                  <p style={{ color: "#6b7280" }}>No games as Black recorded.</p>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9em" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "#6b7280", borderBottom: "1px solid #e5e7eb" }}>
                        <th style={{ padding: "6px 4px" }}>ECO</th>
                        <th style={{ padding: "6px 4px" }}>Opening</th>
                        <th style={{ padding: "6px 4px" }}>Games</th>
                        <th style={{ padding: "6px 4px" }}>Win %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.repertoire.black.map((entry) => (
                        <tr key={entry.eco + entry.name} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "8px 4px", fontWeight: 600 }}>{entry.eco}</td>
                          <td style={{ padding: "8px 4px" }}>{entry.name}</td>
                          <td style={{ padding: "8px 4px" }}>{String(entry.count)}</td>
                          <td style={{ padding: "8px 4px" }}>{String(entry.win_rate)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>

          {/* Detected Weaknesses */}
          <section style={{ marginBottom: 32 }}>
            <h3>Detected Tactical & Strategic Weaknesses</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
              {report.weaknesses.map((w) => (
                <div
                  key={w.title}
                  style={{
                    border: "1px solid #fed7aa",
                    background: "#fffbeb",
                    borderRadius: 8,
                    padding: 16,
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: "0.75em",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      color: "#b45309",
                      marginBottom: 6,
                    }}
                  >
                    {w.category}
                  </span>
                  <h4 style={{ margin: "0 0 6px", color: "#92400e" }}>{w.title}</h4>
                  <p style={{ margin: "0 0 8px", fontSize: "0.85em", color: "#78350f", fontWeight: 500 }}>
                    Metric: {w.metric}
                  </p>
                  <p style={{ margin: "0 0 10px", fontSize: "0.9em", color: "#451a03", lineHeight: 1.4 }}>
                    {w.description}
                  </p>
                  <div style={{ fontSize: "0.85em", color: "#92400e" }}>
                    <strong>Focus:</strong> {w.focus_area}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Head-to-Head */}
          <section style={{ marginBottom: 32 }}>
            <h3>Head-to-Head Comparison</h3>
            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                padding: 16,
                background: "#f9fafb",
                display: "flex",
                justifyContent: "space-around",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "1.75em", fontWeight: 700, color: "#1e3a8a" }}>
                  {String(report.head_to_head.player_win_rate)}%
                </div>
                <div style={{ fontSize: "0.85em", color: "#4b5563" }}>Your Win Rate</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "1.75em", fontWeight: 700, color: "#4b5563" }}>
                  {String(report.head_to_head.draw_rate)}%
                </div>
                <div style={{ fontSize: "0.85em", color: "#4b5563" }}>Draw Rate</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "1.75em", fontWeight: 700, color: "#dc2626" }}>
                  {String(report.head_to_head.scouted_win_rate)}%
                </div>
                <div style={{ fontSize: "0.85em", color: "#4b5563" }}>Opponent Win Rate</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "1.75em", fontWeight: 700, color: "#111827" }}>
                  {String(report.head_to_head.total_games)}
                </div>
                <div style={{ fontSize: "0.85em", color: "#4b5563" }}>Total Matchups</div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
