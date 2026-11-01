import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  sanitizePreferences,
  usePreferencesStore,
} from "./preferences";
import { soundManager } from "../utils/sound";

describe("sanitizePreferences", () => {
  it("returns defaults for non-objects", () => {
    expect(sanitizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(sanitizePreferences("nope")).toEqual(DEFAULT_PREFERENCES);
    expect(sanitizePreferences(42)).toEqual(DEFAULT_PREFERENCES);
  });

  it("keeps valid values and drops invalid ones", () => {
    const prefs = sanitizePreferences({
      boardTheme: "obsidian",
      showCoordinates: false,
      autoPromotion: "x",
      moveInput: "drag",
      confirmMoves: "yes",
      unknownKey: true,
    });
    expect(prefs.boardTheme).toBe("obsidian");
    expect(prefs.showCoordinates).toBe(false);
    expect(prefs.autoPromotion).toBe(DEFAULT_PREFERENCES.autoPromotion);
    expect(prefs.moveInput).toBe("drag");
    expect(prefs.confirmMoves).toBe(DEFAULT_PREFERENCES.confirmMoves);
    expect(prefs).not.toHaveProperty("unknownKey");
  });
});

describe("usePreferencesStore", () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().resetPreferences();
  });

  it("persists changes to localStorage", () => {
    usePreferencesStore.getState().setPreference("boardTheme", "tournament");
    const stored = JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    expect(stored.boardTheme).toBe("tournament");
    expect(usePreferencesStore.getState().preferences.boardTheme).toBe("tournament");
  });

  it("toggles boolean preferences", () => {
    const before = usePreferencesStore.getState().preferences.showLegalMoves;
    usePreferencesStore.getState().togglePreference("showLegalMoves");
    expect(usePreferencesStore.getState().preferences.showLegalMoves).toBe(!before);
  });

  it("keeps the sound manager in sync", () => {
    usePreferencesStore.getState().setPreference("soundEnabled", false);
    expect(soundManager.isEnabled()).toBe(false);
    usePreferencesStore.getState().resetPreferences();
    expect(soundManager.isEnabled()).toBe(true);
  });
});
