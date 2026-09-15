import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { CookieBanner } from "../components/CookieBanner";
import { Swords, Search, Sparkles, Shield, ArrowRight } from "lucide-react";

export function Landing() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 selection:bg-amber-500/30 selection:text-amber-200">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden pt-20 pb-24 md:pt-28 md:pb-32 px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
          {/* Ambient Glow */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] rounded-full bg-amber-500/10 blur-[120px] pointer-events-none" />

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-semibold mb-6 shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI-Powered Deliberate Chess Sparring</span>
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight max-w-4xl leading-[1.1] mb-6">
            Train smarter.
            <br />
            <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-amber-600 bg-clip-text text-transparent">
              Conquer your real blind spots.
            </span>
          </h1>

          <p className="text-sm sm:text-base md:text-lg text-slate-400 max-w-2xl leading-relaxed mb-10">
            ChessBud connects directly to your Chess.com and Lichess accounts, synthesizes your tactical weaknesses,
            and directs a dynamic Stockfish sparring engine configured specifically to target them.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <Link
              to="/register"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-sm shadow-xl shadow-amber-500/25 transition-all group"
            >
              <span>Start Free Sparring</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 font-semibold text-sm transition-all"
            >
              <span>Sign In to Account</span>
            </Link>
          </div>

          {/* Metrics Teaser */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl w-full mt-16 pt-12 border-t border-slate-800/80">
            <div className="p-4 rounded-2xl border border-slate-800/60 bg-slate-900/40">
              <div className="text-2xl font-extrabold text-amber-400 font-mono">4-Tier</div>
              <div className="text-xs text-slate-400 mt-1">Progressive Coaching</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-800/60 bg-slate-900/40">
              <div className="text-2xl font-extrabold text-slate-100 font-mono">Real-time</div>
              <div className="text-xs text-slate-400 mt-1">Mid-Game Prompting</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-800/60 bg-slate-900/40">
              <div className="text-2xl font-extrabold text-emerald-400 font-mono">100%</div>
              <div className="text-xs text-slate-400 mt-1">Personalized Insights</div>
            </div>
            <div className="p-4 rounded-2xl border border-slate-800/60 bg-slate-900/40">
              <div className="text-2xl font-extrabold text-amber-400 font-mono">Targeted</div>
              <div className="text-xs text-slate-400 mt-1">Opponent Scouting</div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-slate-800/80">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
              Everything you need for deliberate practice
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-2">
              Built on cognitive science and deliberate practice zone rating adjustments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 space-y-4 hover:border-amber-500/30 transition-colors">
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 w-fit">
                <Swords className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">AI Director Sparring</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Spar against a Stockfish engine tuned to your rating with deliberate difficulty biases (+50 to +150 elo)
                and real-time steering commands.
              </p>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 space-y-4 hover:border-amber-500/30 transition-colors">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 w-fit">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">Opponent Scouting</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Prep for upcoming league or tournament rivals. ChessBud analyzes their repertoire, discovers structural weaknesses,
                and crafts sparring simulations.
              </p>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-8 space-y-4 hover:border-amber-500/30 transition-colors">
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 w-fit">
                <Shield className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-100">4-Tier Hint System</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Receive progressive coaching: from overarching tactical principles to positional nudges, situational explanations,
                and finally concrete engine moves.
              </p>
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <CookieBanner />
    </div>
  );
}
