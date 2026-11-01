import { createStore } from "./createStore";
import { soundManager } from "../utils/sound";

export type BoardThemePreference = "walnut" | "tournament" | "obsidian";
export type PromotionPreference = "ask" | "q";
export type MoveInputPreference = "both" | "click" | "drag";

export interface PlayerPreferences {
  boardTheme: BoardThemePreference;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  highlightLastMove: boolean;
  autoPromotion: PromotionPreference;
  confirmMoves: boolean;
  enablePremoves: boolean;
  moveInput: MoveInputPreference;
  soundEnabled: boolean;
  autoFlipForBlack: boolean;
  showMaterial: boolean;
}

export const DEFAULT_PREFERENCES: PlayerPreferences = {
  boardTheme: "walnut",
  showCoordinates: true,
  showLegalMoves: true,
  highlightLastMove: true,
  autoPromotion: "ask",
  confirmMoves: false,
  enablePremoves: true,
  moveInput: "both",
  soundEnabled: true,
  autoFlipForBlack: true,
  showMaterial: true,
};

export const PREFERENCES_STORAGE_KEY = "chessbud_preferences";

const BOOLEAN_KEYS = [
  "showCoordinates",
  "showLegalMoves",
  "highlightLastMove",
  "confirmMoves",
  "enablePremoves",
  "soundEnabled",
  "autoFlipForBlack",
  "showMaterial",
] as const satisfies readonly (keyof PlayerPreferences)[];

const ENUM_VALUES = {
  boardTheme: ["walnut", "tournament", "obsidian"],
  autoPromotion: ["ask", "q"],
  moveInput: ["both", "click", "drag"],
} as const;

/**
 * Validate a value loaded from storage. Unknown keys are dropped and invalid
 * values fall back to defaults, so a corrupted or outdated blob never breaks
 * the board.
 */
export function sanitizePreferences(raw: unknown): PlayerPreferences {
  const result: PlayerPreferences = { ...DEFAULT_PREFERENCES };
  if (!raw || typeof raw !== "object") return result;
  const source = raw as Record<string, unknown>;

  for (const key of BOOLEAN_KEYS) {
    const value = source[key];
    if (typeof value === "boolean") result[key] = value;
  }

  const theme = source.boardTheme;
  if (typeof theme === "string" && (ENUM_VALUES.boardTheme as readonly string[]).includes(theme)) {
    result.boardTheme = theme as BoardThemePreference;
  }
  const promo = source.autoPromotion;
  if (typeof promo === "string" && (ENUM_VALUES.autoPromotion as readonly string[]).includes(promo)) {
    result.autoPromotion = promo as PromotionPreference;
  }
  const input = source.moveInput;
  if (typeof input === "string" && (ENUM_VALUES.moveInput as readonly string[]).includes(input)) {
    result.moveInput = input as MoveInputPreference;
  }
  return result;
}

function loadPreferences(): PlayerPreferences {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_PREFERENCES };
    const stored = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!stored) return { ...DEFAULT_PREFERENCES };
    return sanitizePreferences(JSON.parse(stored));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function persistPreferences(prefs: PlayerPreferences): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Storage can be unavailable (private mode, quota); preferences stay in memory.
  }
}

interface PreferencesState {
  preferences: PlayerPreferences;
  setPreference: <K extends keyof PlayerPreferences>(key: K, value: PlayerPreferences[K]) => void;
  togglePreference: (key: (typeof BOOLEAN_KEYS)[number]) => void;
  resetPreferences: () => void;
}

const initial = loadPreferences();
soundManager.setEnabled(initial.soundEnabled);

export const usePreferencesStore = createStore<PreferencesState>((set, get) => ({
  preferences: initial,
  setPreference: (key, value) => {
    const next = { ...get().preferences, [key]: value };
    persistPreferences(next);
    if (key === "soundEnabled") soundManager.setEnabled(Boolean(value));
    set({ preferences: next });
  },
  togglePreference: (key) => {
    const current = get().preferences[key];
    get().setPreference(key, !current);
  },
  resetPreferences: () => {
    const next = { ...DEFAULT_PREFERENCES };
    persistPreferences(next);
    soundManager.setEnabled(next.soundEnabled);
    set({ preferences: next });
  },
}));

/** Convenience hook returning just the preference object. */
export function usePreferences(): PlayerPreferences {
  return usePreferencesStore((s) => s.preferences);
}
