import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../stores/auth";
import { Swords, Search, Sparkles, LogOut, Menu, X } from "lucide-react";

export function Navbar() {
  const token = useAuthStore((s) => s.token);
  const player = useAuthStore((s) => s.player);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    clearAuth();
  };

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md sticky top-0 z-40 app-header">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <div className="flex items-center gap-8">
            <Link to={token ? "/" : "/landing"} className="flex items-center gap-2.5 group brand-link">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:border-amber-500/60 transition-colors shadow-sm brand-icon">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-extrabold tracking-tight text-slate-100 text-lg">
                Chess<span className="text-amber-400">Bud</span>
              </span>
            </Link>

            {/* Desktop Navigation Links */}
            {token && (
              <nav className="hidden md:flex items-center gap-1.5 nav-links">
                <Link
                  to="/"
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all nav-link ${
                    location.pathname === "/"
                      ? "bg-slate-800 text-amber-400 border border-slate-700 shadow-sm active"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </Link>
                <Link
                  to="/sparring"
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all nav-link ${
                    location.pathname.startsWith("/sparring")
                      ? "bg-slate-800 text-amber-400 border border-slate-700 shadow-sm active"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Sparring</span>
                </Link>
                <Link
                  to="/scouting"
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all nav-link ${
                    location.pathname.startsWith("/scouting")
                      ? "bg-slate-800 text-amber-400 border border-slate-700 shadow-sm active"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Scouting</span>
                </Link>
              </nav>
            )}
          </div>

          {/* Desktop Right Side */}
          <div className="hidden md:flex items-center gap-3">
            {token ? (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300 user-pill">
                  <div className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] user-avatar">
                    {player?.email ? player.email[0]?.toUpperCase() : "P"}
                  </div>
                  <span className="max-w-[150px] truncate font-mono text-[11px]">{player?.email ?? "Player"}</span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition text-xs font-medium btn btn-ghost btn-sm"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-slate-100 hover:bg-slate-900 transition btn btn-ghost btn-sm"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition btn btn-primary btn-sm"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden items-center">
            <button
              onClick={() => { setMobileMenuOpen(!mobileMenuOpen); }}
              className="p-2 text-slate-400 hover:text-slate-200 rounded-xl hover:bg-slate-900 transition"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-950 p-4 space-y-3">
          {token && (
            <div className="space-y-1">
              <Link
                to="/"
                onClick={() => { setMobileMenuOpen(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-900"
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Dashboard</span>
              </Link>
              <Link
                to="/sparring"
                onClick={() => { setMobileMenuOpen(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-900"
              >
                <Swords className="w-4 h-4 text-amber-400" />
                <span>Sparring</span>
              </Link>
              <Link
                to="/scouting"
                onClick={() => { setMobileMenuOpen(false); }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-900"
              >
                <Search className="w-4 h-4 text-amber-400" />
                <span>Scouting</span>
              </Link>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
            {token ? (
              <>
                <span className="text-xs text-slate-300 font-mono truncate">{player?.email ?? "Player"}</span>
                <button
                  type="button"
                  onClick={() => {
                    handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10 rounded-xl transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 w-full">
                <Link
                  to="/login"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className="text-center py-2 px-3 rounded-xl border border-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-900"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className="text-center py-2 px-3 rounded-xl bg-amber-500 text-xs font-bold text-slate-950 shadow"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
