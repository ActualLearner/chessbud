import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../stores/auth";

export function Navbar() {
  const token = useAuthStore((s) => s.token);
  const player = useAuthStore((s) => s.player);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const location = useLocation();

  const handleLogout = () => {
    clearAuth();
  };

  return (
    <header className="app-header">
      <Link to={token ? "/" : "/landing"} className="brand-link">
        <div className="brand-icon">♟</div>
        <span>ChessBud</span>
      </Link>

      {token && (
        <nav className="nav-links">
          <Link
            to="/"
            className={`nav-link ${location.pathname === "/" ? "active" : ""}`}
          >
            Dashboard
          </Link>
          <Link
            to="/sparring"
            className={`nav-link ${
              location.pathname.startsWith("/sparring") ? "active" : ""
            }`}
          >
            Sparring
          </Link>
          <Link
            to="/scouting"
            className={`nav-link ${
              location.pathname.startsWith("/scouting") ? "active" : ""
            }`}
          >
            Scouting
          </Link>
        </nav>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
        {token ? (
          <>
            <div className="user-pill">
              <div className="user-avatar">
                {player?.email ? player.email[0]?.toUpperCase() : "P"}
              </div>
              <span>{player?.email ?? "Player"}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              style={{ fontSize: "0.8rem" }}
            >
              Sign Out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost btn-sm">
              Sign In
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Get Started
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
