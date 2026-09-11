import { useState, useId } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { components } from "../api/schema";

type SparringMode = components["schemas"]["SparringMode"];
type PlayerColor = components["schemas"]["PlayerColor"];

const DIFFICULTY_STEPS = [-100, 0, 50, 150];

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

  const initialMode = mapQueryMode(searchParams.get("mode"));
  const initialFocus = searchParams.get("focus");
  const initialPrompt = initialFocus ? `Focus area: ${initialFocus}` : "";

  const [mode, setMode] = useState<SparringMode>(initialMode);
  const [difficultyIndex, setDifficultyIndex] = useState<number>(1); // default 0 (Match)
  const [preGamePrompt, setPreGamePrompt] = useState<string>(initialPrompt);
  const [midGamePromptingEnabled, setMidGamePromptingEnabled] = useState<boolean>(true);
  const [playerColor, setPlayerColor] = useState<PlayerColor>("white");
  const [showTooltip, setShowTooltip] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const relativeDifficulty = DIFFICULTY_STEPS[difficultyIndex] ?? 0;

  const getDifficultyLabel = (val: number): string => {
    if (val === 0) return "Match (0)";
    if (val > 0) return `+${String(val)}`;
    return String(val);
  };

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.POST("/api/sparring/sessions", {
        body: {
          mode,
          relative_difficulty: relativeDifficulty,
          pre_game_prompt: preGamePrompt.trim() ? preGamePrompt.trim() : null,
          mid_game_prompting_enabled: midGamePromptingEnabled,
          player_color: playerColor,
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

      <form onSubmit={(e) => { void handleSubmit(e); }} className="setup-form">
        <div className="form-group">
          <label htmlFor={modeId}>Sparring Mode</label>
          <select
            id={modeId}
            value={mode}
            onChange={(e) => {
              const newMode = e.target.value as SparringMode;
              setMode(newMode);
              if (newMode === "freeform") {
                setMidGamePromptingEnabled(true);
              }
            }}
          >
            <option value="freeform">Freeform (Standard)</option>
            <option value="opening_drill">Opening Drill</option>
            <option value="weakness_targeting">Weakness Targeting</option>
            <option value="strength_testing">Strength Testing</option>
            <option value="opponent_informed">Opponent-Informed</option>
          </select>
        </div>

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
        </div>

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? "Launching Session..." : "Start Sparring Session"}
        </button>
      </form>
    </div>
  );
}
