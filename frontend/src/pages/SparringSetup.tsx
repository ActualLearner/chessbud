import { useState, useId } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { Swords, BookOpen } from "lucide-react";

type SparringMode = components["schemas"]["SparringMode"];
type PlayerColor = components["schemas"]["PlayerColor"];
type OpeningDrillInfo = components["schemas"]["OpeningDrillInfo"];

const DIFFICULTY_STEPS = [-100, 0, 50, 150];

const DEFAULT_OPENINGS: OpeningDrillInfo[] = [
  { eco: "B90", name: "Sicilian Defense: Najdorf Variation", pgn: "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6" },
  { eco: "C50", name: "Italian Game: Giuoco Piano", pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5" },
  { eco: "D30", name: "Queen's Gambit Declined", pgn: "1. d4 d5 2. c4 e6" },
  { eco: "B12", name: "Caro-Kann Defense: Advance Variation", pgn: "1. e4 c6 2. d4 d5 3. e5 Bf5" },
  { eco: "C00", name: "French Defense: Normal", pgn: "1. e4 e6" },
  { eco: "A45", name: "Trompowsky Attack", pgn: "1. d4 Nf6 2. Bg5" },
];

function mapQueryMode(modeParam: string | null): SparringMode {
  if (!modeParam) return "freeform";
  const normalized = modeParam.toLowerCase().replace(/\s+/g, "_").replace(/\+/g, "_");
  if (
    normalized === "freeform" ||
    normalized === "opening_drill" ||
    normalized === "weakness_targeting" ||
    normalized === "strength_testing" ||
    normalized === "opponent_informed"
  ) {
    return normalized;
  }
  return "freeform";
}

export function SparringSetup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const modeId = useId();
  const openingFilterId = useId();
  const openingSelectId = useId();
  const difficultyId = useId();
  const colorId = useId();
  const promptId = useId();
  const midGameId = useId();

  const initialMode = mapQueryMode(searchParams.get("mode"));
  const initialFocus = searchParams.get("focus");
  const initialScoutingReportId = searchParams.get("scouting_report_id");
  const initialOpponentSubmode = searchParams.get("opponent_submode") ?? "against_weaknesses";

  const [mode, setMode] = useState<SparringMode>(initialMode);
  const [difficultyIndex, setDifficultyIndex] = useState<number>(1); // Match (0) default
  const [playerColor, setPlayerColor] = useState<PlayerColor>("white");
  const [preGamePrompt, setPreGamePrompt] = useState<string>(
    initialFocus ? `Focus area: ${initialFocus}` : ""
  );
  const [midGamePromptingEnabled, setMidGamePromptingEnabled] = useState<boolean>(
    initialMode !== "opening_drill"
  );
  const [selectedOpening, setSelectedOpening] = useState<OpeningDrillInfo | null>(
    DEFAULT_OPENINGS[0] ?? null
  );
  const [openingSearch, setOpeningSearch] = useState<string>("");
  const [showTooltip, setShowTooltip] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const { data: openingsList } = useQuery({
    queryKey: ["openings"],
    queryFn: async () => {
      const res = await api.GET("/api/sparring/openings");
      return (res.data) ?? DEFAULT_OPENINGS;
    },
    enabled: mode === "opening_drill",
  });

  const availableOpenings: OpeningDrillInfo[] = openingsList ?? DEFAULT_OPENINGS;
  const filteredOpenings = availableOpenings.filter(
    (o: OpeningDrillInfo) =>
      o.name.toLowerCase().includes(openingSearch.toLowerCase()) ||
      o.eco.toLowerCase().includes(openingSearch.toLowerCase())
  );

  const relativeDifficulty = DIFFICULTY_STEPS[difficultyIndex] ?? 0;

  const getDifficultyLabel = (val: number): string => {
    if (val === 0) return "Match (0)";
    if (val > 0) return `+${String(val)}`;
    return String(val);
  };

  const handleModeChange = (newMode: SparringMode) => {
    setMode(newMode);
    if (newMode === "opening_drill") {
      setMidGamePromptingEnabled(false);
    } else if (newMode === "freeform") {
      setMidGamePromptingEnabled(true);
    }
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.POST("/api/sparring/sessions", {
        body: {
          mode,
          focus_area: initialFocus ?? null,
          relative_difficulty: relativeDifficulty,
          pre_game_prompt: preGamePrompt.trim() ? preGamePrompt.trim() : null,
          mid_game_prompting_enabled: midGamePromptingEnabled,
          player_color: playerColor,
          opening: mode === "opening_drill" ? selectedOpening : null,
          scouting_report_id:
            mode === "opponent_informed" && initialScoutingReportId
              ? initialScoutingReportId
              : null,
          opponent_submode:
            mode === "opponent_informed" ? initialOpponentSubmode : null,
        },
      });

      if (res.data) {
        void navigate(`/sparring/${res.data.session_id}`);
      } else {
        setError("Failed to create sparring session. Please try again.");
      }
    } catch {
      setError("An unexpected error occurred while setting up the session.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sparring-setup-page">
      <header className="mb-8 page-header">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-3">
          <Swords className="w-3.5 h-3.5" />
          <span>Stockfish Sparring Configuration</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-100">Start a Sparring Session</h1>
        <p className="text-xs text-slate-400 mt-1">Configure your sparring partner and focus area.</p>
      </header>

      {error && (
        <div role="alert" className="p-4 mb-6 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs error-message">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 md:p-8 shadow-xl space-y-6 setup-form backdrop-blur-sm"
      >
        {/* Sparring Mode Selector */}
        <div className="form-group space-y-2">
          <label htmlFor={modeId} className="block text-xs font-bold text-slate-200 uppercase tracking-wider">
            Sparring Mode
          </label>
          <select
            id={modeId}
            value={mode}
            onChange={(e) => {
              handleModeChange(e.target.value as SparringMode);
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-sm text-slate-100 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition"
          >
            <option value="freeform">Freeform (Standard)</option>
            <option value="opening_drill">Opening Drill</option>
            <option value="weakness_targeting">Weakness Targeting</option>
            <option value="strength_testing">Strength Testing</option>
            <option value="opponent_informed">Opponent-Informed</option>
          </select>
        </div>

        {/* Opening Drill Sub-Picker */}
        {mode === "opening_drill" && (
          <div
            className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-4 opening-picker-section animate-in fade-in"
            data-testid="opening-picker"
          >
            <div className="flex items-center gap-2 text-amber-400">
              <BookOpen className="w-4 h-4" />
              <h3 className="text-sm font-bold tracking-tight">Choose Opening Line to Drill</h3>
            </div>

            <div className="form-group space-y-1">
              <label htmlFor={openingFilterId} className="block text-xs text-slate-300">
                Search Opening (ECO or Name)
              </label>
              <input
                id={openingFilterId}
                type="text"
                value={openingSearch}
                onChange={(e) => {
                  setOpeningSearch(e.target.value);
                }}
                placeholder="e.g. B90 or Najdorf"
                className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="form-group space-y-1">
              <label htmlFor={openingSelectId} className="block text-xs text-slate-300">
                Select Opening Line
              </label>
              <select
                id={openingSelectId}
                value={selectedOpening?.eco ?? ""}
                onChange={(e) => {
                  const found = availableOpenings.find((o: OpeningDrillInfo) => o.eco === e.target.value);
                  if (found) setSelectedOpening(found);
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              >
                {filteredOpenings.map((o: OpeningDrillInfo) => (
                  <option key={o.eco} value={o.eco}>
                    {o.eco} - {o.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedOpening && (
              <p className="text-xs text-slate-300 font-mono bg-slate-900/80 p-3 rounded-xl border border-slate-800 opening-moves-preview">
                <strong className="text-amber-400">Initial Line:</strong> {selectedOpening.pgn}
              </p>
            )}
          </div>
        )}

        {/* Difficulty Slider with Deliberate Practice Tooltip */}
        <div className="form-group space-y-2">
          <div className="flex items-center justify-between label-with-tooltip">
            <label htmlFor={difficultyId} className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              Relative Difficulty: <span className="text-amber-400 font-mono font-extrabold">{getDifficultyLabel(relativeDifficulty)}</span>
            </label>
            <button
              type="button"
              className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-slate-700 text-slate-400 hover:text-amber-400 hover:border-amber-500 text-xs transition tooltip-trigger"
              aria-label="Explain deliberate practice zone"
              onClick={() => {
                setShowTooltip(!showTooltip);
              }}
            >
              ?
            </button>
          </div>

          {showTooltip && (
            <aside className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs text-slate-300 leading-relaxed shadow-lg animate-in fade-in tooltip-content" role="note">
              <strong className="text-amber-400">Deliberate Practice Zone:</strong> Playing slightly above your rating (+50
              to +150) accelerates pattern recognition and tactical alertness without causing
              excessive discouragement.
            </aside>
          )}

          <input
            id={difficultyId}
            type="range"
            min="0"
            max="3"
            step="1"
            value={difficultyIndex}
            onChange={(e) => {
              setDifficultyIndex(Number(e.target.value));
            }}
            aria-valuetext={getDifficultyLabel(relativeDifficulty)}
            className="w-full accent-amber-500 cursor-pointer"
          />

          <div className="flex justify-between text-xs font-mono text-slate-400 px-1 slider-labels">
            <span>-100</span>
            <span>Match (0)</span>
            <span>+50</span>
            <span>+150</span>
          </div>
        </div>

        {/* Player Color */}
        <div className="form-group space-y-2">
          <label htmlFor={colorId} className="block text-xs font-bold text-slate-200 uppercase tracking-wider">
            Your Color
          </label>
          <select
            id={colorId}
            value={playerColor}
            onChange={(e) => {
              setPlayerColor(e.target.value as PlayerColor);
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-2.5 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="white">White (You move first)</option>
            <option value="black">Black (Engine moves first)</option>
          </select>
        </div>

        {/* Pre-Game Prompt */}
        <div className="form-group space-y-2">
          <label htmlFor={promptId} className="block text-xs font-bold text-slate-200 uppercase tracking-wider">
            Pre-Game Prompt (Optional)
          </label>
          <textarea
            id={promptId}
            rows={3}
            value={preGamePrompt}
            onChange={(e) => {
              setPreGamePrompt(e.target.value);
            }}
            placeholder="Brief the Director (e.g. Test my defense against the Sicilian, or play sharp attacking lines)..."
            className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none leading-relaxed"
          />
        </div>

        {/* Mid-Game Prompting Checkbox */}
        <div className="form-group space-y-2 pt-2 border-t border-slate-800 checkbox-group">
          <label htmlFor={midGameId} className="flex items-center gap-3 cursor-pointer text-xs font-semibold text-slate-200">
            <input
              id={midGameId}
              type="checkbox"
              checked={midGamePromptingEnabled}
              onChange={(e) => {
                setMidGamePromptingEnabled(e.target.checked);
              }}
              className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-amber-500 focus:ring-amber-500/20"
            />
            <span>Enable Mid-Game Prompting (allows in-game steering)</span>
          </label>
          {mode === "opening_drill" && (
            <p className="text-xs text-slate-400 pl-7 field-explanation">
              Note: Mid-Game Prompting is disabled by default in Opening Drill mode so you can
              focus on practicing the selected opening line without steering distractions.
            </p>
          )}
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl text-sm font-bold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 disabled:opacity-50 transition btn-primary"
        >
          <Swords className="w-4 h-4" />
          <span>{submitting ? "Launching Session..." : "Start Sparring Session"}</span>
        </button>
      </form>
    </div>
  );
}
