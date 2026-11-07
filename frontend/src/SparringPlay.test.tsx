import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MockWebSocket,
  START_FEN,
  latestSocket,
  mockSessionDetail,
  renderSession,
} from "./test/sparringHarness";
import { usePreferencesStore } from "./stores/preferences";

describe("Sparring session quality-of-play", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocket);
    localStorage.clear();
    usePreferencesStore.getState().resetPreferences();
  });

  async function startGame() {
    mockSessionDetail();
    renderSession();
    await screen.findByRole("heading", { name: /Sparring Session/i });
    const ws = latestSocket();
    ws.triggerMessage({ type: "init", fen: START_FEN, turn: "white", initial_moves: [] });
    return ws;
  }

  it("steps back through the game with the arrow keys", async () => {
    const ws = await startGame();
    ws.triggerMessage({
      type: "init",
      fen: START_FEN,
      turn: "white",
      initial_moves: ["e4", "e5"],
    });
    expect(await screen.findByText("e5")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText(/Reviewing ply 1 of 2/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.queryByText(/Reviewing ply/i)).not.toBeInTheDocument();
  });

  it("opens the shortcut list with ?", async () => {
    await startGame();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("list", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    expect(screen.getByText("Request a hint")).toBeInTheDocument();
  });

  it("hides the material balance when the preference is off", async () => {
    usePreferencesStore.getState().setPreference("showMaterial", false);
    await startGame();
    expect(screen.queryByTestId("material-balance")).not.toBeInTheDocument();
  });
});
