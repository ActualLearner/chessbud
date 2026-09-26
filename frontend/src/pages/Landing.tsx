import React from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { CookieBanner } from "../components/CookieBanner";
import { Swords, Search, Shield, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";

/* ─── fade-up helper — each element gets its own delay ─── */
function FadeUp({
  delay = 0,
  className,
  style,
  children,
}: {
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <div className={className} style={style}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] as const, delay }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/* ─── chessboard SVG overlay at hero bottom ─── */
function ChessboardOverlay() {
  const squareSize = 48;
  const cols = 18;
  const rows = 5;
  const squares: React.ReactElement[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) {
        squares.push(
          <rect
            key={`${r}-${c}`}
            x={c * squareSize}
            y={r * squareSize}
            width={squareSize}
            height={squareSize}
            fill="rgba(255,255,255,1)"
          />
        );
      }
    }
  }
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 left-0 right-0 h-[240px] overflow-hidden"
      style={{ opacity: 0.05 }}
    >
      <svg
        width={cols * squareSize}
        height={rows * squareSize}
        className="absolute bottom-0 left-1/2 -translate-x-1/2"
      >
        {squares}
      </svg>
      {/* fade-to-bg gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/60 to-transparent" />
    </div>
  );
}

const metrics = [
  { label: "4-Tier Hints" },
  { label: "Real-time Steering" },
  { label: "100% Personalized" },
  { label: "Opponent Scouting" },
];

const features = [
  {
    icon: Swords,
    iconBg: "bg-amber-500/10 border-amber-500/20 text-amber-400",
    title: "AI Director Sparring",
    description:
      "Spar against a Stockfish engine tuned to your rating with deliberate difficulty biases (+50 to +150 elo) and real-time steering commands.",
  },
  {
    icon: Search,
    iconBg: "bg-teal-500/10 border-teal-500/20 text-teal-400",
    title: "Opponent Scouting",
    description:
      "Prep for upcoming league or tournament rivals. ChessBud analyzes their repertoire, discovers structural weaknesses, and crafts sparring simulations.",
  },
  {
    icon: Shield,
    iconBg: "bg-purple-500/10 border-purple-500/20 text-purple-400",
    title: "4-Tier Hint System",
    description:
      "Receive progressive coaching: from overarching tactical principles to positional nudges, situational explanations, and finally concrete engine moves.",
  },
];

export function Landing() {
  return (
    <div
      className="min-h-screen flex flex-col text-slate-100 selection:bg-amber-500/30 selection:text-amber-200"
      style={{ backgroundColor: "#09090b" }}
    >
      <Navbar />

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="relative overflow-hidden pt-24 pb-32 md:pt-32 md:pb-40 px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">

          {/* Amber radial bloom — top-center */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/3"
            style={{
              width: 600,
              height: 600,
              borderRadius: "50%",
              background:
                "radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)",
            }}
          />

          {/* Chessboard pattern at hero bottom */}
          <ChessboardOverlay />

          {/* Badge pill */}
          <FadeUp delay={0} className="relative z-10 mb-8">
            <motion.div
              animate={{
                boxShadow: [
                  "0 0 0 0 rgba(245,158,11,0)",
                  "0 0 0 6px rgba(245,158,11,0.12)",
                  "0 0 0 0 rgba(245,158,11,0)",
                ],
              }}
              transition={{
                duration: 2.4,
                ease: "easeInOut" as const,
                repeat: Infinity,
                repeatType: "loop" as const,
              }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-amber-500/30 bg-amber-500/[0.07] text-amber-400 text-xs font-semibold tracking-wide"
            >
              <span>♟</span>
              <span>AI-Powered Deliberate Training</span>
            </motion.div>
          </FadeUp>

          {/* Headline */}
          <FadeUp delay={0.15} className="relative z-10">
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight max-w-4xl leading-[1.08] mb-6">
              <span className="text-white">Train smarter.</span>
              <br />
              <span className="bg-gradient-to-r from-amber-300 to-amber-500 bg-clip-text text-transparent">
                Conquer your real blind spots.
              </span>
            </h1>
          </FadeUp>

          {/* Subtitle */}
          <FadeUp delay={0.3} className="relative z-10">
            <p className="text-base leading-relaxed text-slate-400 max-w-xl mb-10">
              ChessBud connects to your Chess.com and Lichess accounts, synthesizes your
              tactical weaknesses, and directs a dynamic Stockfish sparring engine
              configured specifically to target them.
            </p>
          </FadeUp>

          {/* CTA buttons */}
          <FadeUp
            delay={0.45}
            className="relative z-10 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto"
          >
            <Link
              to="/register"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-[#09090b] font-bold text-sm shadow-lg shadow-amber-500/20 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] group"
            >
              <span>Start Free Sparring</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>

            <Link
              to="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl border bg-white/[0.03] hover:bg-white/[0.06] text-slate-200 font-semibold text-sm transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              style={{ borderColor: "rgba(255,255,255,0.10)" }}
            >
              <span>Sign In to Account</span>
            </Link>
          </FadeUp>

          {/* Metric pills */}
          <FadeUp
            delay={0.6}
            className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 mt-12 pt-10 w-full max-w-2xl"
            style={{ borderTop: "1px solid rgba(255,255,255,0.06)" } as React.CSSProperties}
          >
            {metrics.map(({ label }) => (
              <div
                key={label}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-300"
                style={{
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                  aria-hidden="true"
                />
                {label}
              </div>
            ))}
          </FadeUp>
        </section>

        {/* ── Features ── */}
        <section
          className="py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto"
          style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
              Everything you need for deliberate practice
            </h2>
            <p className="text-sm text-slate-500 mt-3">
              Built on cognitive science and deliberate practice zone rating adjustments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {features.map(({ icon: Icon, iconBg, title, description }) => (
              <motion.div
                key={title}
                whileHover={{ y: -2 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
                className="group rounded-2xl p-7 space-y-4 transition-colors duration-200"
                style={{
                  backgroundColor: "#0f1117",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor =
                    "rgba(255,255,255,0.12)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.borderColor =
                    "rgba(255,255,255,0.06)";
                }}
              >
                <div className={`p-3 rounded-xl border w-fit ${iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-100 tracking-tight">
                  {title}
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
              </motion.div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
      <CookieBanner />
    </div>
  );
}
