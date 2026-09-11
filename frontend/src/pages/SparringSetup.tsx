import { useState, useId } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";

type SparringMode = components["schemas"]["SparringMode"];
type PlayerColor = components["schemas"]["PlayerColor"];
type OpeningDrillInfo = components["schemas"]["OpeningDrillInfo"];

const DIFFICULTY_STEPS = [-100, 0, 50, 150];

const DEFAULT_OPENINGS: OpeningDrillInfo[] = [
  {
    eco: "B90",
    name: "Sicilian Defense: Najdorf Variation",
    pgn: "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5",
  },
  {
    eco: "B12",
    name: "Caro-Kann Defense: Advance Variation",
    pgn: "1. e4 c6 2. d4 d5 3. e5 Bf5",
  },
  {
    eco: "C50",
    name: "Italian Game: Giuoco Piano",
    pgn: "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5",
  },
  {
    eco: "C65",
    name: "Ruy Lopez: Berlin Defense",
    pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6",
  },
  {
    eco: "D30",
    name: "Queen's Gambit Declined",
    pgn: "1. d4 d5 2. c4 e6",
  },
  {
    eco: "E60",
    name: "King's Indian Defense",
    pgn: "1. d4 Nf6 2. c4 g6",
  },
  {
    eco: "C00",
    name: "French Defense",
    pgn: "1. e4 e6",
  },
];

function mapQueryMode(modeParam: string | null): SparringMode {
  if (!modeParam) return "freeform";
  const normalized = modeParam.toLowerCase().replace(/\s+/g, "_");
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
  const difficultyId = useId();
  const promptId = useId();
  const midGameId = useId();
  const colorId = useId();
  const openingFilterId = useId();
  const openingSelectId = useId();

  const initialMode = mapQueryMode(searchParams.get("mode"));
  const initialFocus = searchParams.get("focus");
  const initialPrompt = initialFocus ? `Focus area: ${initialFocus}` : "";
  const initialScoutingReportId = searchParams.get("scouting_report_id");
  const initialOpponentSubmode = searchParams.get("opponent_submode") ?? "against_weaknesses";

  const [mode, setMode] = useState<SparringMode>(initialMode);
  const [difficultyIndex, setDifficultyIndex] = useState<number>(1); // default 0 (Match)
  const [preGamePrompt, setPreGamePrompt] = useState<string>(initialPrompt);
  const [midGamePromptingEnabled, setMidGamePromptingEnabled] = useState<boolean>(
    initialMode !== "opening_drill"
  );
  const [playerColor, setPlayerColor] = useState<PlayerColor>("white");
  const [showTooltip, setShowTooltip] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Opening Drill state
  const [openingSearch, setOpeningSearch] = useState<string>("");
  const [selectedOpening, setSelectedOpening] = useState<OpeningDrillInfo | null>(
    DEFAULT_OPENINGS[0] ?? null
  );

  const { data: openingsList } = useQuery({
    queryKey: ["openings"],
    queryFn: async () => {
      const res = await api.GET("/api/sparring/openings");
      return res.data ?? DEFAULT_OPENINGS;
    },
    enabled: mode === "opening_drill",
  });

  const availableOpenings = openingsList ?? DEFAULT_OPENINGS;
  const filteredOpenings = availableOpenings.filter(
    (o) =>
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
    <div className="sparring-setup-page">
      <header className="page-header">
        <h1>Start a Sparring Session</h1>
        <p>Configure your sparring partner and focus area.</p>
      </header>

      {error && (
        <div role="alert" className="error-message">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="setup-form"
      >
        <div className="form-group">
          <label htmlFor={modeId}>Sparring Mode</label>
          <select
            id={modeId}
            value={mode}
            onChange={(e) => {
              handleModeChange(e.target.value as SparringMode);
            }}
          >
            <option value="freeform">Freeform (Standard)</option>
            <option value="opening_drill">Opening Drill</option>
            <option value="weakness_targeting">Weakness Targeting</option>
            <option value="strength_testing">Strength Testing</option>
            <option value="opponent_informed">Opponent-Informed</option>
          </select>
        </div>

        {mode === "opening_drill" && (
          <div className="opening-picker-section" data-testid="opening-picker">
            <h3>Choose Opening Line to Drill</h3>
            <div className="form-group">
              <label htmlFor={openingFilterId}>Search Opening (ECO or Name)</label>
              <input
                id={openingFilterId}
                type="text"
                value={openingSearch}
                onChange={(e) => {
                  setOpeningSearch(e.target.value);
                }}
                placeholder="e.g. B90 or Najdorf"
              />
            </div>

            <div className="form-group">
              <label htmlFor={openingSelectId}>Select Opening Line</label>
              <select
                id={openingSelectId}
                value={selectedOpening?.eco ?? ""}
                onChange={(e) => {
                  const found = availableOpenings.find((o) => o.eco === e.target.value);
                  if (found) setSelectedOpening(found);
                }}
              >
                {filteredOpenings.map((o) => (
                  <option key={o.eco} value={o.eco}>
                    {o.eco} - {o.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedOpening && (
              <p className="opening-moves-preview">
                <strong>Initial Line:</strong> {selectedOpening.pgn}
              </p>
            )}
          </div>
        )}

        <div className="form-group">
          <div className="label-with-tooltip">
            <label htmlFor={difficultyId}>
              Relative Difficulty: <strong>{getDifficultyLabel(relativeDifficulty)}</strong>
            </label>
            <button
              type="button"
              className="tooltip-trigger"
              aria-label="Explain deliberate practice zone"
              onClick={() => {
                setShowTooltip(!showTooltip);
              }}
            >
              ?
            </button>
          </div>

          {showTooltip && (
            <aside className="tooltip-content" role="note">
              <strong>Deliberate Practice Zone:</strong> Playing slightly above your rating (+50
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
          />
          <div className="slider-labels">
            <span>-100</span>
            <span>Match (0)</span>
            <span>+50</span>
            <span>+150</span>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor={colorId}>Your Color</label>
          <select
            id={colorId}
            value={playerColor}
            onChange={(e) => {
              setPlayerColor(e.target.value as PlayerColor);
            }}
          >
            <option value="white">White (You move first)</option>
            <option value="black">Black (Engine moves first)</option>
          </select>
        </div>

        <div className="form-group">
          <label htmlFor={promptId}>Pre-Game Prompt (Optional)</label>
          <textarea
            id={promptId}
            rows={3}
            value={preGamePrompt}
            onChange={(e) => {
              setPreGamePrompt(e.target.value);
            }}
            placeholder="Brief the Director (e.g. Test my defense against the Sicilian, or play sharp attacking lines)..."
          />
        </div>

        <div className="form-group checkbox-group">
          <label htmlFor={midGameId}>
            <input
              id={midGameId}
              type="checkbox"
              checked={midGamePromptingEnabled}
              onChange={(e) => {
                setMidGamePromptingEnabled(e.target.checked);
              }}
            />
            Enable Mid-Game Prompting (allows in-game steering)
          </label>
          {mode === "opening_drill" && (
            <p className="field-explanation">
              Note: Mid-Game Prompting is disabled by default in Opening Drill mode so you can
              focus on practicing the selected opening line without steering distractions.
            </p>
          )}
        </div>

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? "Launching Session..." : "Start Sparring Session"}
        </button>
      </form>
    </div>
  );
}
