import { useState } from "react";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";

interface ConnectAccountModalProps {
  onSuccess?: () => void;
}

export function ConnectAccountModal({ onSuccess }: ConnectAccountModalProps) {
  const player = useAuthStore((s) => s.player);
  const updatePlayer = useAuthStore((s) => s.updatePlayer);

  const [type, setType] = useState<"chessdotcom" | "lichess">("chessdotcom");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!player || player.onboarding_dismissed) {
    return null;
  }

  async function handleDismiss() {
    try {
      await api.POST("/api/profile/dismiss-modal", {});
    } finally {
      updatePlayer({ onboarding_dismissed: true });
    }
  }

  async function handleConnect(e: React.SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { data } = await api.POST("/api/profile/sources", {
        body: { type, username },
      });

      if (!data) {
        setError("Failed to connect account. Please check the username.");
        return;
      }

      await handleDismiss();
      onSuccess?.();
    } catch {
      setError("Failed to connect data source");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Connect your account">
      <div className="modal-content">
        <h3>Connect your Chess Account</h3>
        <p>
          Connect your Chess.com or Lichess account to let ChessBud analyze your games and uncover your blind spots.
        </p>

        {error && <div role="alert" className="error-message">{error}</div>}

        <form
          onSubmit={(e) => {
            void handleConnect(e);
          }}
        >
          <div>
            <label htmlFor="modal-source-type">Platform</label>
            <select
              id="modal-source-type"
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
            <label htmlFor="modal-username">Username</label>
            <input
              id="modal-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
              required
              placeholder="Enter your username"
            />
          </div>

          <div className="modal-actions">
            <button type="submit" disabled={loading}>
              {loading ? "Connecting..." : "Connect and Import"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void handleDismiss();
              }}
            >
              Skip for now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
