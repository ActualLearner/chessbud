import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../stores/auth";
import { Swords, Search, Sparkles, LogOut, Menu, X, Target, BookOpen, BarChart3, Trophy, Settings } from "./UI/Icons";
import { FadeIn } from "./UI/Motion";

export function Navbar() {
  const token = useAuthStore((s) => s.token);
  const player = useAuthStore((s) => s.player);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    clearAuth();
  };

  const initials = player?.email
    ? player.email[0]?.toUpperCase()
    : "P";

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium px-3 py-1.5 rounded-lg transition-all nav-link ${
      active
        ? "bg-white/[0.07] text-white border border-white/[0.08] active"
        : "text-[#94a3b8] hover:text-white hover:bg-white/[0.04]"
    }`;

  const mobileNavLinkClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all nav-link ${
      active
        ? "bg-white/[0.07] text-white border border-white/[0.08] active"
        : "text-[#94a3b8] hover:text-white hover:bg-white/[0.04]"
    }`;

  return (
    <header className="bg-[#09090b]/95 backdrop-blur-xl border-b border-white/[0.05] sticky top-0 z-40 app-header">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">

          {/* Brand + Desktop Nav */}
          <div className="flex items-center gap-8">
            {/* Logo */}
            <Link
              to={token ? "/" : "/landing"}
              className="flex items-center gap-1.5 group brand-link"
            >
              <span className="text-amber-400 text-base leading-none select-none">♟</span>
              <span className="font-extrabold tracking-tight text-white text-[1.05rem] leading-none">
                Chess<span className="text-amber-400">Bud</span>
              </span>
            </Link>

            {/* Desktop Navigation Links */}
            {token && (
              <nav className="hidden md:flex items-center gap-1 nav-links">
                <Link
                  to="/"
                  className={navLinkClass(location.pathname === "/")}
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Dashboard
                  </span>
                </Link>
                <Link
                  to="/sparring"
                  className={navLinkClass(location.pathname.startsWith("/sparring"))}
                >
                  <span className="flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5" />
                    Sparring
                  </span>
                </Link>
                <Link
                  to="/scouting"
                  className={navLinkClass(location.pathname.startsWith("/scouting"))}
                >
                  <span className="flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5" />
                    Scouting
                  </span>
                </Link>
                <Link
                  to="/puzzles"
                  className={navLinkClass(location.pathname.startsWith("/puzzles"))}
                >
                  <span className="flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" />
                    Puzzles
                  </span>
                </Link>
                <Link
                  to="/openings"
                  className={navLinkClass(location.pathname.startsWith("/openings"))}
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Openings
                  </span>
                </Link>
                <Link
                  to="/study"
                  className={navLinkClass(location.pathname.startsWith("/study"))}
                >
                  <span className="flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5" />
                    Study Plan
                  </span>
                </Link>
                <Link
                  to="/analysis"
                  className={navLinkClass(location.pathname.startsWith("/analysis"))}
                >
                  <span className="flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Analysis
                  </span>
                </Link>
              </nav>
            )}
          </div>

          {/* Desktop Right Side */}
          <div className="hidden md:flex items-center gap-2">
            {token ? (
              <div className="flex items-center gap-2">
                {/* User pill */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06] user-pill">
                  <div
                    className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] shrink-0 user-avatar"
                    aria-hidden="true"
                  >
                    {initials}
                  </div>
                  <span className="text-[#94a3b8] text-xs font-mono max-w-[140px] truncate">
                    {player?.email ?? "Player"}
                  </span>
                </div>

                <Link
                  to="/settings"
                  className="p-1.5 text-[#94a3b8] hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
                  title="Settings"
                  aria-label="Settings"
                >
                  <Settings className="w-3.5 h-3.5" />
                </Link>

                {/* Sign-out */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[#94a3b8] hover:text-rose-400 hover:bg-rose-500/[0.08] rounded-lg text-sm transition-all btn btn-ghost btn-sm"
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
                  className="px-3 py-1.5 rounded-lg text-sm font-medium text-[#94a3b8] hover:text-white hover:bg-white/[0.04] transition-all btn btn-ghost btn-sm"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-[#09090b] transition-all btn btn-primary btn-sm"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger */}
          <div className="flex md:hidden items-center">
            <button
              onClick={() => { setMobileMenuOpen(!mobileMenuOpen); }}
              className="p-2 text-[#94a3b8] hover:text-white hover:bg-white/[0.04] rounded-lg transition-all"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <FadeIn
          className="md:hidden bg-[#09090b] border-t border-white/[0.05] px-4 pb-4 pt-3 space-y-1"
        >
            {token && (
              <div className="space-y-0.5 mb-3">
                <Link
                  to="/"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname === "/")}
                >
                  <Sparkles className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Dashboard</span>
                </Link>
                <Link
                  to="/sparring"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/sparring"))}
                >
                  <Swords className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Sparring</span>
                </Link>
                <Link
                  to="/scouting"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/scouting"))}
                >
                  <Search className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Scouting</span>
                </Link>
                <Link
                  to="/puzzles"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/puzzles"))}
                >
                  <Target className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Puzzles</span>
                </Link>
                <Link
                  to="/openings"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/openings"))}
                >
                  <BookOpen className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Openings</span>
                </Link>
                <Link
                  to="/study"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/study"))}
                >
                  <Trophy className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Study Plan</span>
                </Link>
                <Link
                  to="/analysis"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/analysis"))}
                >
                  <BarChart3 className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Analysis</span>
                </Link>
                <Link
                  to="/settings"
                  onClick={() => { setMobileMenuOpen(false); }}
                  className={mobileNavLinkClass(location.pathname.startsWith("/settings"))}
                >
                  <Settings className="w-4 h-4 text-amber-400/80 shrink-0" />
                  <span>Settings</span>
                </Link>
              </div>
            )}

            <div className="pt-3 border-t border-white/[0.05] flex items-center justify-between">
              {token ? (
                <>
                  <div className="flex items-center gap-2 user-pill">
                    <div
                      className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0 user-avatar"
                      aria-hidden="true"
                    >
                      {initials}
                    </div>
                    <span className="text-[#94a3b8] text-xs font-mono truncate max-w-[160px]">
                      {player?.email ?? "Player"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-[#94a3b8] hover:text-rose-400 hover:bg-rose-500/[0.08] rounded-lg transition-all btn btn-ghost btn-sm"
                    aria-label="Sign Out"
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
                    className="text-center py-2 px-3 rounded-lg text-sm font-medium text-[#94a3b8] hover:text-white hover:bg-white/[0.04] border border-white/[0.06] transition-all btn btn-ghost btn-sm"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => { setMobileMenuOpen(false); }}
                    className="text-center py-2 px-3 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-[#09090b] transition-all btn btn-primary btn-sm"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </FadeIn>
        )}
    </header>
  );
}
