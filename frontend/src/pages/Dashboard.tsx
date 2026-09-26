import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { ConnectAccountModal } from "../components/ConnectAccountModal";
import { InsightsView } from "../components/InsightsView";
import { Swords, Search, Download, Database, Plus, Trash2, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";

export function Dashboard() {
  const [type, setType] = useState<"chessdotcom" | "lichess">("chessdotcom");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: profile, refetch } = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await api.GET("/api/profile");
      return res.data ?? null;
    },
    refetchInterval: (query) => {
      const sources = query.state.data?.data_sources;
      const hasSyncing = sources?.some((s) => !s.last_synced_at);
      return hasSyncing ? 1000 : false;
    },
  });

  async function handleConnect(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const { data } = await api.POST("/api/profile/sources", {
        body: { type, username },
      });

      if (!data) {
        setError("Failed to connect data source. Account may already be connected.");
        return;
      }

      setUsername("");
      await refetch();
    } catch {
      setError("An unexpected error occurred while connecting.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.DELETE("/api/profile/sources/{source_id}", {
        params: { path: { source_id: id } },
      });
      await refetch();
    } catch {
      setError("Failed to disconnect data source.");
    }
  }

  const sources = profile?.data_sources ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 dashboard-page">
      <ConnectAccountModal
        onSuccess={() => {
          void refetch();
        }}
      />

      {/* ── Top Row: Title + Actions ── */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 dashboard-header">
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-slate-500 tracking-wide uppercase">
            Welcome back
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">Dashboard</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 header-actions">
          <Link
            to="/sparring"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-black font-semibold text-sm transition-all duration-150 btn-primary btn-sparring"
          >
            <Swords className="w-4 h-4" />
            <span>Start Sparring</span>
          </Link>

          <Link
            to="/scouting"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/10 hover:border-white/20 bg-white/[0.03] hover:bg-white/[0.06] text-slate-300 hover:text-slate-100 font-semibold text-sm transition-all duration-150 btn-secondary btn-scouting"
          >
            <Search className="w-4 h-4" />
            <span>Scout Opponents</span>
          </Link>

          <a
            href="/api/profile/export"
            download="chessbud_games.pgn"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-500 hover:text-slate-300 font-medium text-sm transition-all duration-150 btn-export"
          >
            <Download className="w-4 h-4" />
            <span>Export PGN</span>
          </a>
        </div>
      </header>

      {/* ── Data Sources Card ── */}
      <section
        className="bg-[#0f1117] border border-white/[0.06] rounded-2xl p-5 data-sources-section"
      >
        {/* Section header */}
        <div className="flex items-center gap-2 mb-5">
          <Database className="w-4 h-4 text-amber-500/80" />
          <h2 className="text-sm font-semibold text-slate-200 tracking-tight">Data Sources</h2>
        </div>

        {/* Error banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 mb-4 rounded-xl bg-rose-500/[0.08] border border-rose-500/20 text-rose-400 text-xs error-message"
          >
            {error}
          </div>
        )}

        {/* Connect form — horizontal row */}
        <form
          className="flex flex-col sm:flex-row gap-2.5 mb-5 connect-source-form"
          onSubmit={(e) => {
            void handleConnect(e);
          }}
        >
          <select
            id="source-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value as "chessdotcom" | "lichess");
            }}
            className="bg-[#161b27] border border-white/[0.08] text-sm text-slate-200 rounded-xl px-3.5 py-2 focus:border-amber-500/50 focus:ring-0 focus:outline-none transition-colors sm:w-40"
          >
            <option value="chessdotcom">Chess.com</option>
            <option value="lichess">Lichess</option>
          </select>

          <input
            id="source-username"
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
            }}
            required
            placeholder="Username on platform"
            className="flex-1 bg-[#161b27] border border-white/[0.08] text-sm text-slate-200 placeholder:text-slate-600 rounded-xl px-3.5 py-2 focus:border-amber-500/50 focus:ring-0 focus:outline-none transition-colors"
          />

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-black font-semibold text-sm transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none sm:shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{submitting ? "Connecting…" : "Connect Account"}</span>
          </button>
        </form>

        {/* Sources list */}
        <div className="sources-list">
          {sources.length === 0 ? (
            <p className="text-xs text-slate-600 italic py-1">
              No data sources connected yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {sources.map((s, i) => (
                <motion.li
                  key={s.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.06, ease: "easeOut" }}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-white/[0.06] bg-white/[0.02] source-item"
                >
                  {/* Left: platform badge + username */}
                  <div className="flex items-center gap-3 min-w-0 source-info">
                    <span
                      className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide ${
                        s.type === "chessdotcom"
                          ? "bg-amber-500/15 text-amber-400 border border-amber-500/20"
                          : "bg-slate-700/60 text-slate-400 border border-white/[0.06]"
                      }`}
                    >
                      {s.type === "chessdotcom" ? "Chess.com" : "Lichess"}
                    </span>
                    <span className="text-sm font-mono text-slate-300 truncate">
                      {s.username}
                    </span>
                  </div>

                  {/* Right: status + delete */}
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] source-status">
                      {s.last_synced_at ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                          Synced
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 font-medium syncing-badge">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Syncing…
                        </span>
                      )}
                    </span>

                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-slate-600 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-150 btn-danger"
                      onClick={() => {
                        void handleDelete(s.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ── Insights ── */}
      <InsightsView sources={sources} />
    </div>
  );
}
