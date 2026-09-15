import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="brand-link" style={{ fontSize: "1.15rem" }}>
            <div className="brand-icon">♟</div>
            <span>ChessBud</span>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", maxWidth: "300px" }}>
            AI-driven chess sparring & deliberate practice coaching based on your real Chess.com & Lichess games.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
            <a
              href="https://github.com/ActualLearner/chessbud"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
            >
              GitHub ↗
            </a>
            <a
              href="https://chessbud-api.azurewebsites.net/docs"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{ padding: "0.35rem 0.75rem", fontSize: "0.8rem" }}
            >
              API Docs ↗
            </a>
          </div>
        </div>

        <div>
          <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
            Product
          </h4>
          <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.875rem" }}>
            <li><Link to="/sparring">AI Sparring</Link></li>
            <li><Link to="/scouting">Opponent Scouting</Link></li>
            <li><Link to="/">Weakness Targeting</Link></li>
          </ul>
        </div>

        <div>
          <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
            Platform
          </h4>
          <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.875rem" }}>
            <li><a href="https://chess.com" target="_blank" rel="noreferrer">Chess.com Sync</a></li>
            <li><a href="https://lichess.org" target="_blank" rel="noreferrer">Lichess Sync</a></li>
            <li><a href="https://stockfishchess.org" target="_blank" rel="noreferrer">Stockfish Engine</a></li>
          </ul>
        </div>

        <div>
          <h4 style={{ fontSize: "0.85rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "0.75rem" }}>
            Legal
          </h4>
          <ul style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.875rem" }}>
            <li><a href="#privacy">Privacy Policy</a></li>
            <li><a href="#terms">Terms of Service</a></li>
            <li><a href="#cookies">Cookie Policy</a></li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} ChessBud. All rights reserved.</span>
        <div style={{ display: "flex", gap: "1.5rem" }}>
          <span>Privacy</span>
          <span>Terms</span>
          <span>Security</span>
        </div>
      </div>
    </footer>
  );
}
