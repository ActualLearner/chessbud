import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { ConnectAccountModal } from "../components/ConnectAccountModal";
import { InsightsView } from "../components/InsightsView";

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
    <div className="dashboard-page">
      <ConnectAccountModal
        onSuccess={() => {
          void refetch();
        }}
      />

      <header className="dashboard-header">
        <h1>ChessBud Dashboard</h1>
        <p>Connected Player: {profile?.player.email}</p>
        <div className="header-actions">
          <Link to="/sparring" className="btn-primary btn-sparring">
            Start Sparring
          </Link>
          <Link to="/scouting" className="btn-secondary btn-scouting">
            Scout Opponents
          </Link>
          <a href="/api/profile/export" className="btn-export" download="chessbud_games.pgn">
            Export All Games (PGN)
          </a>
        </div>
      </header>

      <section className="data-sources-section">
        <h2>Connected Data Sources</h2>
        {error && <div role="alert" className="error-message">{error}</div>}

        <form
          className="connect-source-form"
          onSubmit={(e) => {
            void handleConnect(e);
          }}
        >
          <div>
            <label htmlFor="source-type">Data Source</label>
            <select
              id="source-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value as "chessdotcom" | "lichess");
              }}
            >
              <option value="chessdotcom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
          </div>

          <div>
            <label htmlFor="source-username">Username</label>
            <input
              id="source-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              required
              placeholder="Username on platform"
            />
          </div>

          <button type="submit" disabled={submitting}>
            {submitting ? "Connecting..." : "Connect Account"}
          </button>
        </form>

        <div className="sources-list">
          {sources.length === 0 ? (
            <p>No data sources connected yet.</p>
          ) : (
            <ul>
              {sources.map((s) => (
                <li key={s.id} className="source-item">
                  <span className="source-info">
                    <strong>{s.type === "chessdotcom" ? "Chess.com" : "Lichess"}:</strong> {s.username}
                  </span>
                  <span className="source-status">
                    {s.last_synced_at ? (
                      `Synced: ${new Date(s.last_synced_at).toLocaleString()}`
                    ) : (
                      <span className="syncing-badge">Import in progress...</span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      void handleDelete(s.id);
                    }}
                  >
                    Disconnect
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <InsightsView sources={sources} />
    </div>
  );
}
