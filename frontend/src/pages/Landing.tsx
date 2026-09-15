import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { CookieBanner } from "../components/CookieBanner";

export function Landing() {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Navbar />

      <main style={{ flex: 1 }}>
        {/* Hero */}
        <section
          style={{
            position: "relative",
            overflow: "hidden",
            padding: "5rem 2rem 4rem",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: "-150px",
              left: "50%",
              transform: "translateX(-50%)",
              width: "600px",
              height: "400px",
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(124, 58, 237, 0.25) 0%, transparent 70%)",
              pointerEvents: "none",
            }}
          />

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.35rem 0.85rem",
              borderRadius: "var(--radius-full)",
              background: "rgba(124, 58, 237, 0.15)",
              border: "1px solid rgba(124, 58, 237, 0.35)",
              color: "#c4b5fd",
              fontSize: "0.85rem",
              fontWeight: 600,
              marginBottom: "1.5rem",
            }}
          >
            ✨ AI-Powered Chess Coaching
          </div>

          <h1
            style={{
              fontSize: "clamp(2.5rem, 5vw, 4rem)",
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: "-0.03em",
              maxWidth: "800px",
              marginBottom: "1.5rem",
            }}
          >
            Train smarter.
            <br />
            <span
              style={{
                background: "linear-gradient(135deg, #a78bfa, #7c3aed, #4f46e5)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Beat your real weaknesses.
            </span>
          </h1>

          <p
            style={{
              fontSize: "1.2rem",
              color: "var(--text-secondary)",
              maxWidth: "600px",
              lineHeight: 1.6,
              marginBottom: "2.5rem",
            }}
          >
            ChessBud connects with your Chess.com &amp; Lichess game history to pinpoint the tactical motifs
            and strategic blind spots you consistently miss — then coaches you against them.
          </p>

          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", justifyContent: "center", marginBottom: "3rem" }}>
            <Link to="/register" className="btn btn-primary" style={{ padding: "0.85rem 2rem", fontSize: "1.05rem" }}>
              Start Training Free →
            </Link>
            <Link to="/login" className="btn btn-secondary" style={{ padding: "0.85rem 2rem", fontSize: "1.05rem" }}>
              Sign In
            </Link>
          </div>

          <div
            style={{
              display: "flex",
              gap: "2rem",
              color: "var(--text-muted)",
              fontSize: "0.85rem",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            <span>✓ No credit card required</span>
            <span>✓ Connect Chess.com or Lichess</span>
            <span>✓ Stockfish-powered sparring</span>
          </div>
        </section>

        {/* Features Grid */}
        <section style={{ maxWidth: "1100px", margin: "0 auto 5rem", padding: "0 2rem" }}>
          <div style={{ textAlign: "center", marginBottom: "3rem" }}>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, textTransform: "uppercase", color: "var(--brand-primary)", letterSpacing: "0.1em" }}>
              Deliberate Practice
            </span>
            <h2 style={{ fontSize: "2.25rem", fontWeight: 800, marginTop: "0.5rem" }}>
              Engineered for measurable rating gains
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.5rem" }}>
            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>🎯</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Weakness Targeting</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Stop playing random games. ChessBud parses your games for recurring tactical errors (hanging pieces, absolute pins, missed forks) so you know exactly what to drill.
              </p>
            </div>

            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>🎬</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>The AI Director</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Our adaptive Director subtly steers Stockfish to test your exact weak areas while keeping difficulty within your Deliberate Practice zone (+50 ELO).
              </p>
            </div>

            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>🔭</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Opponent Scouting</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Preparing for a tournament or club match? Input your opponent's handle to get their full opening repertoire, win-rate breakdown, and an AI battle plan.
              </p>
            </div>

            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>📖</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Opening Drills</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Select any ECO line (Najdorf, Italian, Queen's Gambit) and practice theory against a partner that knows when you deviate from master lines.
              </p>
            </div>

            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>💬</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Mid-Game Steering</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Steer your sparring partner on the fly: type "Play aggressive pawn storm" and watch the engine smoothly transition its positional bias over 4 moves.
              </p>
            </div>

            <div className="section-card">
              <div style={{ fontSize: "2rem", marginBottom: "1rem" }}>💡</div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "0.5rem" }}>Progressive 3-Tier Hints</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                Get nudged without spoiling the tactic. Tier 1 gives a directional clue, Tier 2 highlights candidate pieces, and Tier 3 confirms the exact move.
              </p>
            </div>
          </div>
        </section>

        {/* 4-Step How It Works */}
        <section style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--border-subtle)", borderBottom: "1px solid var(--border-subtle)", padding: "4.5rem 2rem" }}>
          <div style={{ maxWidth: "1000px", margin: "0 auto", textAlign: "center" }}>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "3rem" }}>
              How ChessBud Works
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "2rem" }}>
              <div>
                <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "var(--brand-primary)", color: "#fff", fontWeight: 800, fontSize: "1.2rem", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1rem" }}>
                  1
                </div>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "0.5rem" }}>Connect Accounts</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
                  Link your Chess.com and Lichess handles. Games import automatically.
                </p>
              </div>
              <div>
                <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "var(--brand-primary)", color: "#fff", fontWeight: 800, fontSize: "1.2rem", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1rem" }}>
                  2
                </div>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "0.5rem" }}>AI Finds Weaknesses</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
                  Our models scan positions for tactical motifs and compile your profile.
                </p>
              </div>
              <div>
                <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "var(--brand-primary)", color: "#fff", fontWeight: 800, fontSize: "1.2rem", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1rem" }}>
                  3
                </div>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "0.5rem" }}>Spar Targeted Lines</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
                  Launch sessions calibrated to test your exact weak tactical patterns.
                </p>
              </div>
              <div>
                <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "var(--brand-primary)", color: "#fff", fontWeight: 800, fontSize: "1.2rem", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1rem" }}>
                  4
                </div>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "0.5rem" }}>Climb Your Rating</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
                  Eliminate recurring blunders and convert positional opportunities reliably.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section style={{ maxWidth: "800px", margin: "5rem auto", padding: "0 2rem", textAlign: "center" }}>
          <div style={{ background: "linear-gradient(135deg, rgba(124, 58, 237, 0.2), rgba(79, 70, 229, 0.1))", border: "1px solid rgba(124, 58, 237, 0.35)", borderRadius: "var(--radius-xl)", padding: "3rem 2rem" }}>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "1rem" }}>Ready to find your blind spots?</h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
              Join chess players training with deliberate practice today.
            </p>
            <Link to="/register" className="btn btn-primary" style={{ padding: "0.85rem 2.5rem", fontSize: "1.05rem" }}>
              Create Free Account →
            </Link>
          </div>
        </section>
      </main>

      <Footer />
      <CookieBanner />
    </div>
  );
}
