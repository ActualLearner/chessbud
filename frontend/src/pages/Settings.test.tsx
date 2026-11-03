import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { Settings } from "./Settings";
import { usePreferencesStore } from "../stores/preferences";

function renderSettings() {
  return render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>
  );
}

describe("Settings page", () => {
  beforeEach(() => {
    localStorage.clear();
    usePreferencesStore.getState().resetPreferences();
  });

  it("toggles a preference through its switch", async () => {
    const user = userEvent.setup();
    renderSettings();
    const toggle = screen.getByRole("switch", { name: /Show coordinates/i });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(usePreferencesStore.getState().preferences.showCoordinates).toBe(false);
  });

  it("changes the board theme", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole("radio", { name: "Obsidian" }));
    expect(usePreferencesStore.getState().preferences.boardTheme).toBe("obsidian");
  });

  it("switches promotion to auto-queen", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole("radio", { name: "Auto-queen" }));
    expect(usePreferencesStore.getState().preferences.autoPromotion).toBe("q");
  });

  it("resets everything to defaults", async () => {
    const user = userEvent.setup();
    usePreferencesStore.getState().setPreference("confirmMoves", true);
    renderSettings();
    await user.click(screen.getByRole("button", { name: /Reset to defaults/i }));
    expect(usePreferencesStore.getState().preferences.confirmMoves).toBe(false);
  });

  it("renders a live board preview", () => {
    renderSettings();
    expect(screen.getByTestId("settings-preview")).toBeInTheDocument();
  });
});
