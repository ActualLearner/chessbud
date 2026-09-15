import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { ConnectAccountModal } from "../components/ConnectAccountModal";
import { InsightsView } from "../components/InsightsView";
import { Swords, Search, Download, Database, Plus, Trash2, RefreshCw } from "lucide-react";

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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 dashboard-page">
      <ConnectAccountModal
        onSuccess={() => {
          void refetch();
        }}
      />

      {/* Header Banner */}
      <header className="rounded-3xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-950 p-6 md:p-8 shadow-xl mb-8 dashboard-header">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
              <Database className="w-3.5 h-3.5" />
              <span>Deliberate Practice Hub</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">ChessBud Dashboard</h1>
            <p className="text-xs text-slate-400">
              Connected Player: <span className="text-slate-200 font-mono font-medium">{profile?.player.email ?? "Loading player..."}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 header-actions">
            <Link
              to="/sparring"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-bold shadow-lg shadow-amber-500/20 transition-all btn-primary btn-sparring"
            >
              <Swords className="w-4 h-4" />
              <span>Start Sparring</span>
            </Link>
            <Link
              to="/scouting"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 hover:border-slate-600 text-slate-200 text-xs font-semibold transition-all btn-secondary btn-scouting"
            >
              <Search className="w-4 h-4" />
              <span>Scout Opponents</span>
            </Link>
            <a
              href="/api/profile/export"
              download="chessbud_games.pgn"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-medium transition-all btn-export"
            >
              <Download className="w-4 h-4" />
              <span>Export All Games (PGN)</span>
            </a>
          </div>
        </div>
      </header>

      {/* Connected Data Sources Card */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-lg mb-8 data-sources-section">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 tracking-tight">Connected Data Sources</h2>
              <p className="text-xs text-slate-400">Sync games continuously from Chess.com and Lichess</p>
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 mb-5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs error-message">
            {error}
          </div>
        )}

        <form
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-6 connect-source-form"
          onSubmit={(e) => {
            void handleConnect(e);
          }}
        >
          <div className="sm:col-span-4">
            <label htmlFor="source-type" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Data Source
            </label>
            <select
              id="source-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value as "chessdotcom" | "lichess");
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              <option value="chessdotcom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="source-username" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Username
            </label>
            <input
              id="source-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              required
              placeholder="Username on platform"
              className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-white text-slate-950 text-xs font-bold shadow transition disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{submitting ? "Connecting..." : "Connect Account"}</span>
            </button>
          </div>
        </form>

        <div className="sources-list">
          {sources.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-2">No data sources connected yet.</p>
          ) : (
            <ul className="space-y-2">
              {sources.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-800 bg-slate-900/90 source-item"
                >
                  <span className="text-xs text-slate-200 source-info">
                    <strong className="text-amber-400 font-semibold">{s.type === "chessdotcom" ? "Chess.com" : "Lichess"}:</strong>{" "}
                    <span className="font-mono">{s.username}</span>
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] source-status">
                      {s.last_synced_at ? (
                        <span className="text-slate-400">
                          Synced: {new Date(s.last_synced_at).toLocaleString()}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 font-medium syncing-badge">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Import in progress...
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 transition btn-danger"
                      onClick={() => {
                        void handleDelete(s.id);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Insights Section */}
      <InsightsView sources={sources} />
    </div>
  );
}
