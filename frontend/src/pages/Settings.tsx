import { Chessboard } from "../components/Chessboard/Chessboard";
import { Card, CardHeader, CardTitle, CardDescription } from "../components/UI/Card";
import { Settings as SettingsIcon, RotateCcw } from "../components/UI/Icons";
import {
  usePreferencesStore,
  type BoardThemePreference,
  type MoveInputPreference,
  type PlayerPreferences,
  type PromotionPreference,
} from "../stores/preferences";

const PREVIEW_FEN = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";

type BooleanPreference = {
  [K in keyof PlayerPreferences]: PlayerPreferences[K] extends boolean ? K : never;
}[keyof PlayerPreferences];

interface ToggleRowProps {
  label: string;
  description: string;
  prefKey: BooleanPreference;
}

function ToggleRow({ label, description, prefKey }: ToggleRowProps) {
  const value = usePreferencesStore((s) => s.preferences[prefKey]);
  const toggle = usePreferencesStore((s) => s.togglePreference);
  const id = `pref-${prefKey}`;
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-white/[0.04] last:border-0">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-slate-200 cursor-pointer">
          {label}
        </label>
        <p className="text-xs text-slate-500 mt-0.5">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => {
          toggle(prefKey);
        }}
        className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${
          value ? "bg-amber-500" : "bg-slate-700"
        }`}
      >
        <span
          className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
            value ? "left-5" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

interface ChoiceRowProps<T extends string> {
  label: string;
  description: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

function ChoiceRow<T extends string>({ label, description, value, options, onChange }: ChoiceRowProps<T>) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-white/[0.04] last:border-0">
      <div>
        <p className="text-sm font-medium text-slate-200">{label}</p>
        <p className="text-xs text-slate-500 mt-0.5">{description}</p>
      </div>
      <div role="radiogroup" aria-label={label} className="flex gap-1 bg-white/[0.03] p-1 rounded-lg border border-white/[0.06]">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={value === opt.value}
            onClick={() => {
              onChange(opt.value);
            }}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
              value === opt.value ? "bg-amber-500 text-[#09090b]" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Settings() {
  const preferences = usePreferencesStore((s) => s.preferences);
  const setPreference = usePreferencesStore((s) => s.setPreference);
  const resetPreferences = usePreferencesStore((s) => s.resetPreferences);

  return (
    <div className="min-h-screen bg-[#09090b]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <header className="flex items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
              <SettingsIcon className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">Settings</h1>
              <p className="text-xs text-slate-400">Saved on this device and applied to every board.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetPreferences}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-white/[0.08] text-slate-300 hover:bg-white/[0.04]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to defaults
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Board</CardTitle>
                  <CardDescription>How the board looks.</CardDescription>
                </div>
              </CardHeader>
              <div className="px-5 py-2">
                <ChoiceRow<BoardThemePreference>
                  label="Board theme"
                  description="Colour scheme for squares and coordinates."
                  value={preferences.boardTheme}
                  options={[
                    { value: "walnut", label: "Walnut" },
                    { value: "tournament", label: "Tournament" },
                    { value: "obsidian", label: "Obsidian" },
                  ]}
                  onChange={(v) => {
                    setPreference("boardTheme", v);
                  }}
                />
                <ToggleRow prefKey="showCoordinates" label="Show coordinates" description="File and rank labels along the board edge." />
                <ToggleRow prefKey="showLegalMoves" label="Show legal moves" description="Dots on the squares the selected piece can reach." />
                <ToggleRow prefKey="highlightLastMove" label="Highlight last move" description="Tint the from and to squares of the previous move." />
                <ToggleRow prefKey="showMaterial" label="Show material balance" description="Captured pieces and the point difference beside the board." />
                <ToggleRow prefKey="autoFlipForBlack" label="Play from Black's side" description="Flip the board automatically when you have the black pieces." />
              </div>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Moves</CardTitle>
                  <CardDescription>How you enter moves.</CardDescription>
                </div>
              </CardHeader>
              <div className="px-5 py-2">
                <ChoiceRow<MoveInputPreference>
                  label="Move input"
                  description="Click a piece then a square, drag it, or both."
                  value={preferences.moveInput}
                  options={[
                    { value: "both", label: "Both" },
                    { value: "click", label: "Click" },
                    { value: "drag", label: "Drag" },
                  ]}
                  onChange={(v) => {
                    setPreference("moveInput", v);
                  }}
                />
                <ChoiceRow<PromotionPreference>
                  label="Pawn promotion"
                  description="Ask every time, or always promote to a queen."
                  value={preferences.autoPromotion}
                  options={[
                    { value: "ask", label: "Ask" },
                    { value: "q", label: "Auto-queen" },
                  ]}
                  onChange={(v) => {
                    setPreference("autoPromotion", v);
                  }}
                />
                <ToggleRow prefKey="confirmMoves" label="Confirm moves" description="Review each move before it is sent to the engine." />
                <ToggleRow prefKey="enablePremoves" label="Premoves" description="Queue your next move while the engine is thinking." />
                <ToggleRow prefKey="soundEnabled" label="Sound effects" description="Move, capture and check sounds." />
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <p className="text-[11px] uppercase tracking-widest text-slate-500 mb-3">Preview</p>
            <div className="rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/20" data-testid="settings-preview">
              <Chessboard
                fen={PREVIEW_FEN}
                lastMove={preferences.highlightLastMove ? { from: "d1", to: "h5" } : null}
                theme={preferences.boardTheme}
                showCoordinates={preferences.showCoordinates}
                showLegalMoves={preferences.showLegalMoves}
                onMove={() => undefined}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
