import { useState, type SyntheticEvent } from "react";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";
import { Database, X, Sparkles } from "lucide-react";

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

  async function handleConnect(e: SyntheticEvent) {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 modal-backdrop"
      role="dialog"
      aria-label="Connect your account"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900/95 p-6 md:p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200 modal-content">
        <button
          type="button"
          onClick={() => {
            void handleDismiss();
          }}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800/60 transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-100 tracking-tight">Connect your Chess Account</h3>
            <p className="text-xs text-slate-400">Step 1 of your deliberate practice setup</p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mb-6">
          Connect your Chess.com or Lichess account to let ChessBud analyze your games and uncover your blind spots.
        </p>

        {error && (
          <div role="alert" className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-medium error-message">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            void handleConnect(e);
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="modal-source-type" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Platform
            </label>
            <select
              id="modal-source-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value as "chessdotcom" | "lichess");
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-sm text-slate-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition"
            >
              <option value="chessdotcom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
          </div>

          <div>
            <label htmlFor="modal-username" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Username
            </label>
            <div className="relative">
              <input
                id="modal-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                }}
                required
                placeholder="Enter your username"
                className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition"
              />
              <Database className="w-4 h-4 text-slate-500 absolute right-3.5 top-3 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800 modal-actions">
            <button
              type="button"
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition btn-secondary"
              onClick={() => {
                void handleDismiss();
              }}
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20 disabled:opacity-50 transition"
            >
              {loading ? "Connecting..." : "Connect and Import"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
