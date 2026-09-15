import { useState, useEffect } from "react";
import { Cookie } from "lucide-react";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("chessbud_cookie_consent");
    if (!consent) {
      setVisible(true);
    }
  }, []);

  const handleConsent = (choice: "all" | "essential") => {
    localStorage.setItem("chessbud_cookie_consent", choice);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 p-4 sm:p-5 rounded-2xl border border-slate-800 bg-slate-900/95 backdrop-blur-md shadow-2xl shadow-black/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-4 duration-300 cookie-banner"
      role="region"
      aria-label="Cookie preferences"
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
          <Cookie className="w-4 h-4" />
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          We use essential local storage to keep you securely authenticated and preserve session state.
          No advertising pixels are used.
        </p>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
        <button
          type="button"
          className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 hover:text-slate-100 text-xs font-semibold text-slate-300 transition-colors btn btn-secondary btn-sm"
          onClick={() => {
            handleConsent("essential");
          }}
        >
          Essential Only
        </button>
        <button
          type="button"
          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow-md shadow-amber-500/20 transition-all btn btn-primary btn-sm"
          onClick={() => {
            handleConsent("all");
          }}
        >
          Accept
        </button>
      </div>
    </div>
  );
}
