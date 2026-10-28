import { useState, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { Search, ShieldAlert, Sparkles, Swords, ArrowRight, User, BookOpen, AlertTriangle } from "../components/UI/Icons";

type ScoutingPlatform = components["schemas"]["ScoutingPlatform"];

export interface RepertoireEntry {
  eco: string;
  name: string;
  count?: number;
  frequency?: number;
  win_rate: number;
  moves?: string[];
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
  draw_rate?: number;
  total_games?: number;
  opening_overlap?: string[];
  summary?: string;
}

export interface ScoutingReportDetail {
  scouted_username: string;
  scouted_platform: ScoutingPlatform;
  total_scouted_games?: number;
  total_games?: number;
  scouted_elo?: number;
  confidence_score?: string;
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
  const [savedReports, setSavedReports] = useState<components["schemas"]["ScoutingReportSummary"][]>([]);

  async function handleLoadSavedReports() {
    try {
      const res = await api.GET("/api/scouting");
      if (Array.isArray(res.data)) {
        setSavedReports(res.data);
      }
    } catch {
      setError("Failed to load recent scouting reports.");
    }
  }

  async function loadExistingReport(id: string) {
    setError(null);
    setLoading(true);
    try {
      const reportRes = await api.GET("/api/scouting/{report_id}", {
        params: { path: { report_id: id } },
      });
      if (!reportRes.data) {
        setError("Failed to retrieve generated scouting report.");
        return;
      }
      const rawReport = reportRes.data.report as unknown as ScoutingReportDetail;
      const merged: ScoutingReportDetail = {
        ...rawReport,
        confidence_score: (
          reportRes.data.confidence_score ||
          rawReport.confidence_score ||
          "low"
        ).toLowerCase(),
      };
      setReportId(id);
      setReport(merged);
    } catch {
      setError("Failed to retrieve scouting report.");
    } finally {
      setLoading(false);
    }
  }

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

      const fetchedReportId = createRes.data.report_id;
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
      const merged: ScoutingReportDetail = {
        ...rawReport,
        confidence_score: (
          rawReport.confidence_score ||
          reportRes.data.confidence_score ||
          "low"
        ).toLowerCase(),
      };
      setReport(merged);
    } catch {
      setError("An unexpected error occurred while scouting.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 scouting-page">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-3">
            <Search className="w-3.5 h-3.5" />
            <span>Targeted Rival Reconnaissance</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">Opponent Scouting</h1>
          <p className="text-xs text-slate-400 mt-1">
            Analyze opponent repertoires, uncover exploitable weaknesses, and prepare game plans.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold transition"
        >
          ← Back to Dashboard
        </Link>
      </header>

      {/* Scout Input Form */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 md:p-8 shadow-xl mb-8 scouting-form-section backdrop-blur-sm">
        <form
          onSubmit={(e) => {
            void handleScout(e);
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
        >
          <div className="sm:col-span-5">
            <label htmlFor={usernameId} className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-2">
              Opponent Username
            </label>
            <input
              id={usernameId}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              placeholder="e.g. MagnusCarlsen, GothamChess"
              className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor={platformId} className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-2">
              Platform
            </label>
            <select
              id={platformId}
              value={platform}
              onChange={(e) => {
                setPlatform(e.target.value as ScoutingPlatform);
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2.5 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            >
              <option value="chessdotcom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={loading || !username.trim()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-md shadow-amber-500/20 disabled:opacity-40 transition"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? "Scouting..." : "Scout Opponent"}</span>
            </button>
          </div>
        </form>

        {error && (
          <div role="alert" className="p-3 mt-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              void handleLoadSavedReports();
            }}
            className="text-xs text-slate-400 hover:text-amber-400 transition underline"
          >
            Load Recent Scouting Reports
          </button>
          {savedReports.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {savedReports.map((sr) => (
                <button
                  key={sr.report_id}
                  type="button"
                  onClick={() => {
                    void loadExistingReport(sr.report_id);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:border-amber-500/40 text-[11px] text-slate-200 transition"
                >
                  {sr.scouted_username} ({sr.scouted_platform})
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Generated Report */}
      {report && (
        <div className="space-y-8 animate-in fade-in duration-300">
          {/* Report Header */}
          <div className="rounded-3xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-950 p-6 md:p-8 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Scouting Intelligence
                </span>
                <h2 className="text-2xl font-extrabold text-slate-100 mt-1">
                  Report: {report.scouted_username}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Analyzed {String(report.total_scouted_games ?? report.total_games ?? 0)} recent games on {report.scouted_platform}
                  {report.scouted_elo ? ` • Est. Elo ${String(report.scouted_elo)}` : ""}
                </p>
              </div>

              <div
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border uppercase tracking-wider ${
                  (report.confidence_score ?? "low") === "high"
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    : (report.confidence_score ?? "low") === "moderate"
                    ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                    : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                }`}
                data-testid="confidence-badge"
              >
                {(report.confidence_score ?? "low").toUpperCase()}
              </div>
            </div>

            {/* Low Confidence Warning */}
            {(report.confidence_score ?? "low") === "low" && (
              <div
                role="alert"
                className="mt-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-3"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>
                    Low Confidence Warning: Fewer than 20 games were found for {report.scouted_username} on {report.scouted_platform}.
                  </strong>{" "}
                  Historical statistics, repertoire breakdown, and strategic assessments may be incomplete or inaccurate.
                  Exercise discretion when preparing based on this data.
                </div>
              </div>
            )}

            {/* Matchup Summary / Director Strategy */}
            <div className="mt-6 pt-6 border-t border-slate-800/80">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                Director Strategy & Matchup Summary
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/90 p-4 rounded-2xl border border-slate-800 font-medium">
                {report.matchup_summary}
              </p>
            </div>

            {/* Sparring Launch Actions */}
            <div className="mt-6 pt-6 border-t border-slate-800/80 flex flex-wrap gap-4">
              <button
                type="button"
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 transition"
                onClick={() => {
                  void navigate(
                    `/sparring?mode=opponent_informed&scouting_report_id=${reportId ?? ""}&opponent_submode=against_weaknesses`
                  );
                }}
              >
                <Swords className="w-4 h-4" />
                <span>Spar Against Their Weaknesses</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl text-xs font-semibold border border-slate-700 bg-slate-800/90 hover:bg-slate-800 text-slate-200 transition"
                onClick={() => {
                  void navigate(
                    `/sparring?mode=opponent_informed&scouting_report_id=${reportId ?? ""}&opponent_submode=against_strengths`
                  );
                }}
              >
                <span>Practice Against Their Strengths</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Repertoire Breakdown */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 md:p-8 shadow-xl space-y-6">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-400" />
              Preferred Repertoire
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* White */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 pb-2 border-b border-slate-800">
                  As White ({String(report.repertoire.white.length)} lines)
                </h4>
                {report.repertoire.white.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">No games as White recorded.</p>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800">
                        <th className="pb-2 font-semibold">ECO</th>
                        <th className="pb-2 font-semibold">Opening</th>
                        <th className="pb-2 font-semibold">Games</th>
                        <th className="pb-2 font-semibold">Win %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {report.repertoire.white.map((entry) => (
                        <tr key={entry.eco + entry.name} className="hover:bg-slate-800/40">
                          <td className="py-2.5 font-mono font-bold text-amber-400">{entry.eco}</td>
                          <td className="py-2.5 text-slate-200">
                            <div>{entry.name}</div>
                            {entry.moves && entry.moves.length > 0 && (
                              <div className="text-[10px] font-mono text-slate-400">
                                {entry.moves.join(" ")}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 font-mono text-slate-400">
                            {String(entry.count ?? entry.frequency ?? 0)}
                          </td>
                          <td className="py-2.5 font-mono font-semibold text-emerald-400">{String(entry.win_rate)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Black */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 pb-2 border-b border-slate-800">
                  As Black ({String(report.repertoire.black.length)} lines)
                </h4>
                {report.repertoire.black.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">No games as Black recorded.</p>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800">
                        <th className="pb-2 font-semibold">ECO</th>
                        <th className="pb-2 font-semibold">Opening</th>
                        <th className="pb-2 font-semibold">Games</th>
                        <th className="pb-2 font-semibold">Win %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {report.repertoire.black.map((entry) => (
                        <tr key={entry.eco + entry.name} className="hover:bg-slate-800/40">
                          <td className="py-2.5 font-mono font-bold text-amber-400">{entry.eco}</td>
                          <td className="py-2.5 text-slate-200">
                            <div>{entry.name}</div>
                            {entry.moves && entry.moves.length > 0 && (
                              <div className="text-[10px] font-mono text-slate-400">
                                {entry.moves.join(" ")}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 font-mono text-slate-400">
                            {String(entry.count ?? entry.frequency ?? 0)}
                          </td>
                          <td className="py-2.5 font-mono font-semibold text-emerald-400">{String(entry.win_rate)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </section>

          {/* Detected Weaknesses */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 md:p-8 shadow-xl space-y-6">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              Detected Tactical & Strategic Weaknesses
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {report.weaknesses.map((w) => (
                <div
                  key={w.title}
                  className="rounded-2xl border border-rose-900/40 bg-gradient-to-b from-rose-950/20 to-slate-900/80 p-5 space-y-2 hover:border-rose-700/60 transition"
                >
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-rose-400 px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/20">
                    {w.category}
                  </span>
                  <h4 className="text-sm font-bold text-slate-100">{w.title}</h4>
                  <p className="text-[11px] font-mono text-rose-300">Metric: {w.metric}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{w.description}</p>
                  <div className="text-xs text-amber-400 pt-1 font-medium">
                    <strong>Focus:</strong> {w.focus_area}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Head to Head */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 md:p-8 shadow-xl space-y-6">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <User className="w-4 h-4 text-amber-400" />
              Head-to-Head Comparison
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/90 text-center space-y-1">
                <div className="text-2xl font-extrabold text-emerald-400 font-mono">
                  {String(report.head_to_head.player_win_rate)}%
                </div>
                <div className="text-xs text-slate-400">Your Win Rate</div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/90 text-center space-y-1">
                <div className="text-2xl font-extrabold text-slate-300 font-mono">
                  {String(report.head_to_head.draw_rate ?? 0)}%
                </div>
                <div className="text-xs text-slate-400">Draw Rate</div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/90 text-center space-y-1">
                <div className="text-2xl font-extrabold text-rose-400 font-mono">
                  {String(report.head_to_head.scouted_win_rate)}%
                </div>
                <div className="text-xs text-slate-400">Opponent Win Rate</div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/90 text-center space-y-1">
                <div className="text-2xl font-extrabold text-slate-100 font-mono">
                  {String(report.head_to_head.total_games ?? report.total_scouted_games ?? report.total_games ?? 0)}
                </div>
                <div className="text-xs text-slate-400">Total Games Analyzed</div>
              </div>
            </div>

            {report.head_to_head.summary && (
              <p className="text-xs text-slate-300">{report.head_to_head.summary}</p>
            )}
            {report.head_to_head.opening_overlap && report.head_to_head.opening_overlap.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400">Shared Openings:</span>
                {report.head_to_head.opening_overlap.map((op) => (
                  <span
                    key={op}
                    className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300"
                  >
                    {op}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
