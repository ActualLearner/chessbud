import { useState, type SyntheticEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? "/";

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { data } = await api.POST("/api/auth/login", {
        body: { email, password },
      });

      if (!data) {
        setError("Invalid email or password");
        return;
      }

      setAuth(data.access_token, data.player);
      void navigate(from, { replace: true });
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <h2>Player Login</h2>
      {error && <div role="alert" className="error-message">{error}</div>}
      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
      >
        <div>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
            required
            autoComplete="email"
          />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
            required
            autoComplete="current-password"
          />
        </div>
        <button type="submit" disabled={loading}>
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div className="oauth-buttons">
        <a href="/api/auth/oauth/google" className="btn-oauth google">
          Sign in with Google
        </a>
        <a href="/api/auth/oauth/github" className="btn-oauth github">
          Sign in with GitHub
        </a>
      </div>

      <p>
        Don't have an account? <Link to="/register">Create Player Account</Link>
      </p>
    </div>
  );
}
