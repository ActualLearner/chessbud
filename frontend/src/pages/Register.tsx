import { useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";

export function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  async function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { data } = await api.POST("/api/auth/register", {
        body: { email, password },
      });

      if (!data) {
        setError("Registration failed. Email may already be in use.");
        return;
      }

      setAuth(data.access_token, data.player);
      void navigate("/", { replace: true });
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="register-page">
      <h2>Create Player Account</h2>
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
            autoComplete="new-password"
          />
        </div>
        <button type="submit" disabled={loading}>
          {loading ? "Creating account..." : "Register"}
        </button>
      </form>

      <div className="oauth-buttons">
        <a href="/api/auth/oauth/google" className="btn-oauth google">
          Sign up with Google
        </a>
        <a href="/api/auth/oauth/github" className="btn-oauth github">
          Sign up with GitHub
        </a>
      </div>

      <p>
        Already have an account? <Link to="/login">Sign In</Link>
      </p>
    </div>
  );
}
