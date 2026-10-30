import { Link } from "react-router-dom";
import { Sparkles, ExternalLink, ShieldCheck } from "./UI/Icons";
import { apiBaseUrl } from "../api/client";

export function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 text-slate-400 mt-auto footer">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 footer-inner">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-12 pb-12 border-b border-slate-800/80">
          {/* Brand & About Column */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 group brand-link">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:border-amber-500/60 transition-colors shadow-sm brand-icon">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-extrabold tracking-tight text-slate-100 text-lg">
                Chess<span className="text-amber-400">Bud</span>
              </span>
            </Link>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              AI-driven chess sparring &amp; deliberate practice coaching based on your real Chess.com &amp; Lichess games.
            </p>
            <div className="flex items-center gap-2.5 pt-2">
              <a
                href="https://github.com/ActualLearner/chessbud"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:bg-slate-800 hover:text-slate-100 text-xs font-semibold text-slate-300 transition-colors btn btn-secondary shadow-sm"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="opacity-80">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                <span>GitHub</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
              <a
                href={`${apiBaseUrl}/docs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:bg-slate-800 hover:text-slate-100 text-xs font-semibold text-slate-300 transition-colors btn btn-secondary shadow-sm"
              >
                <span>API Docs</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            </div>
          </div>

          {/* Product Links */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Product
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="/sparring" className="text-slate-400 hover:text-amber-400 transition-colors">
                  AI Sparring
                </Link>
              </li>
              <li>
                <Link to="/puzzles" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Tactical Puzzles
                </Link>
              </li>
              <li>
                <Link to="/study" className="text-slate-400 hover:text-amber-400 transition-colors">
                  7-Day Study Plan
                </Link>
              </li>
              <li>
                <Link to="/analysis" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Analysis Board
                </Link>
              </li>
              <li>
                <Link to="/openings" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Opening Explorer
                </Link>
              </li>
              <li>
                <Link to="/scouting" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Opponent Scouting
                </Link>
              </li>
              <li>
                <Link to="/" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Weakness Targeting
                </Link>
              </li>
              <li>
                <Link to="/landing" className="text-slate-400 hover:text-amber-400 transition-colors">
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform & Integrations */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Platform
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="https://chess.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-400 transition-colors"
                >
                  <span>Chess.com Sync</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              </li>
              <li>
                <a
                  href="https://lichess.org"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-400 transition-colors"
                >
                  <span>Lichess Sync</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              </li>
              <li>
                <a
                  href="https://stockfishchess.org"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-400 transition-colors"
                >
                  <span>Stockfish Engine</span>
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              </li>
            </ul>
          </div>

          {/* Legal & Policies */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Legal
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="#privacy" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="#terms" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Terms of Service
                </a>
              </li>
              <li>
                <a href="#cookies" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Cookie Policy
                </a>
              </li>
              <li>
                <a href="#security" className="text-slate-400 hover:text-amber-400 transition-colors">
                  Security
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 footer-bottom">
          <div className="flex items-center gap-2">
            <span>© {new Date().getFullYear()} ChessBud. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#privacy" className="hover:text-slate-400 transition-colors">Privacy</a>
            <a href="#terms" className="hover:text-slate-400 transition-colors">Terms</a>
            <a href="#security" className="hover:text-slate-400 transition-colors">Security</a>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <ShieldCheck className="w-3 h-3" />
              <span>Operational</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
