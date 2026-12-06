import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MockWebSocket,
  SESSION_ID,
  START_FEN,
  latestSocket,
  mockSessionDetail,
  renderSession,
} from "./test/sparringHarness";
import { usePreferencesStore } from "./stores/preferences";
import { api } from "./api/client";
import { createClock, loadClock, saveClock, startClock } from "./utils/clock";

describe("Sparring session quality-of-play", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    MockWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocket);
    localStorage.clear();
    usePreferencesStore.getState().resetPreferences();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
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
  function square(container: HTMLElement, sq: string): HTMLElement {
    const el = container.querySelector(`[data-square="${sq}"]`);
    if (!el) throw new Error(`square ${sq} missing`);
    return el as HTMLElement;
  }

  it("plays a queued premove as soon as the engine replies", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    const board = screen.getByTestId("chessboard-container");

    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    expect(ws.sent().filter((m) => m.type === "move")).toEqual([{ type: "move", san: "e4" }]);

    // Engine to move: queue Nf3.
    await user.click(square(board, "g1"));
    await user.click(square(board, "f3"));
    expect(screen.getByTestId("premove-banner")).toHaveTextContent("g1→f3");

    ws.triggerMessage({
      type: "move",
      san: "e5",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    });

    await waitFor(() => {
      expect(ws.sent().filter((m) => m.type === "move")).toEqual([
        { type: "move", san: "e4" },
        { type: "move", san: "Nf3" },
      ]);
    });
    expect(screen.queryByTestId("premove-banner")).not.toBeInTheDocument();
  });

  it("drops a premove that became illegal and says so", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    const board = screen.getByTestId("chessboard-container");

    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    // Premove exd5, hoping Black plays ...d5.
    await user.click(square(board, "e4"));
    await user.click(square(board, "d5"));

    ws.triggerMessage({
      type: "move",
      san: "e5",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    });

    expect(await screen.findByText(/Premove cancelled/i)).toBeInTheDocument();
    expect(ws.sent().filter((m) => m.type === "move")).toHaveLength(1);
  });

  it("cancels a premove with Escape", async () => {
    const user = userEvent.setup();
    await startGame();
    const board = screen.getByTestId("chessboard-container");
    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    await user.click(square(board, "g1"));
    await user.click(square(board, "f3"));
    expect(screen.getByTestId("premove-banner")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("premove-banner")).not.toBeInTheDocument();
  });

  it("does not offer premoves when the preference is off", async () => {
    usePreferencesStore.getState().setPreference("enablePremoves", false);
    const user = userEvent.setup();
    await startGame();
    const board = screen.getByTestId("chessboard-container");
    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    await user.click(square(board, "g1"));
    expect(screen.queryAllByTestId("premove-target")).toHaveLength(0);
  });
  it("asks for confirmation before sending a move when enabled", async () => {
    usePreferencesStore.getState().setPreference("confirmMoves", true);
    const user = userEvent.setup();
    const ws = await startGame();
    const board = screen.getByTestId("chessboard-container");

    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    expect(screen.getByTestId("confirm-move-bar")).toHaveTextContent("Play e4?");
    expect(ws.sent().filter((m) => m.type === "move")).toHaveLength(0);
    // The board previews the move.
    expect(square(board, "e4").querySelector('[data-piece="wp"]')).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(ws.sent().filter((m) => m.type === "move")).toEqual([{ type: "move", san: "e4" }]);
    expect(screen.queryByTestId("confirm-move-bar")).not.toBeInTheDocument();
  });

  it("takes back an unconfirmed move with Escape and confirms with Enter", async () => {
    usePreferencesStore.getState().setPreference("confirmMoves", true);
    const user = userEvent.setup();
    const ws = await startGame();
    const board = screen.getByTestId("chessboard-container");

    await user.click(square(board, "d2"));
    await user.click(square(board, "d4"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("confirm-move-bar")).not.toBeInTheDocument();
    expect(square(board, "d2").querySelector('[data-piece="wp"]')).not.toBeNull();

    await user.click(square(board, "c2"));
    await user.click(square(board, "c4"));
    fireEvent.keyDown(window, { key: "Enter" });
    expect(ws.sent().filter((m) => m.type === "move")).toEqual([{ type: "move", san: "c4" }]);
  });
  it("takes back a move and rebuilds the board from the server's history", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    const board = screen.getByTestId("chessboard-container");
    const takeback = screen.getByRole("button", { name: /Take back/i });
    expect(takeback).toBeDisabled();

    await user.click(square(board, "e2"));
    await user.click(square(board, "e4"));
    ws.triggerMessage({
      type: "move",
      san: "e5",
      fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
    });
    expect(await screen.findByText("e5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Take back/i }));
    expect(ws.sent().map((m) => m.type)).toContain("takeback");

    ws.triggerMessage({
      type: "takeback",
      fen: START_FEN,
      start_fen: START_FEN,
      moves: [],
      undone: ["e4", "e5"],
      turn: "white",
    });

    expect(await screen.findByText("Took back e4 e5.")).toBeInTheDocument();
    expect(screen.queryByText("e5")).not.toBeInTheDocument();
    expect(square(board, "e2").querySelector('[data-piece="wp"]')).not.toBeNull();
  });

  it("offers a draw and waits before allowing another offer after a decline", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    const drawButton = screen.getByRole("button", { name: /Draw/i });
    await user.click(drawButton);
    expect(ws.sent().map((m) => m.type)).toContain("draw_offer");
    expect(screen.getByRole("button", { name: /Offering/i })).toBeDisabled();

    ws.triggerMessage({ type: "draw_declined", reason: "too_early" });
    expect(await screen.findByText(/too early in the game/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Draw/i })).toBeDisabled();
  });

  it("ends the game when the engine accepts a draw", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    await user.click(screen.getByRole("button", { name: /Draw/i }));
    ws.triggerMessage({ type: "game_over", result: "1/2-1/2", reason: "Draw by agreement" });
    expect(await screen.findByTestId("game-over-banner")).toHaveTextContent("Draw by agreement");
  });
  it("starts a rematch with swapped colours from the game-over banner", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    const post = vi.spyOn(api, "POST").mockResolvedValue({
      data: { session_id: "99999999-2222-3333-4444-555555555555" },
      error: undefined,
      response: new Response(),
    });

    ws.triggerMessage({ type: "game_over", result: "0-1", reason: "Resignation" });
    await user.click(await screen.findByRole("button", { name: /Swap colours/i }));

    expect(post).toHaveBeenCalledWith("/api/sparring/sessions/{session_id}/rematch", {
      params: { path: { session_id: "11111111-2222-3333-4444-555555555555" } },
      body: { swap_colors: true },
    });
    // The page remounts for the new session and opens a fresh socket.
    await waitFor(() => {
      expect(MockWebSocket.instances.at(-1)?.url).toContain("99999999-2222-3333-4444-555555555555");
    });
    expect(screen.queryByTestId("game-over-banner")).not.toBeInTheDocument();
  });
  it("links to the saved game's review after the game ends", async () => {
    const user = userEvent.setup();
    const ws = await startGame();
    ws.triggerMessage({
      type: "game_over",
      result: "0-1",
      reason: "Resignation",
      game_id: "abcdabcd-0000-0000-0000-000000000001",
    });
    await user.click(await screen.findByRole("button", { name: /Review game/i }));
    // The harness only routes /sparring/:id, so leaving it unmounts the session page.
    await waitFor(() => {
      expect(screen.queryByTestId("game-over-banner")).not.toBeInTheDocument();
    });
  });

  it("hides the review link when the server sends no game id", async () => {
    const ws = await startGame();
    ws.triggerMessage({ type: "game_over", result: "0-1", reason: "Resignation" });
    await screen.findByTestId("game-over-banner");
    expect(screen.queryByRole("button", { name: /Review game/i })).not.toBeInTheDocument();
  });

  describe("chess clocks", () => {
    const control = { initialMs: 300_000, incrementMs: 3_000 };

    beforeEach(() => {
      // Leave setTimeout real so React Query and Testing Library can settle.
      vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
      vi.setSystemTime(new Date("2026-12-06T18:00:00+03:00"));
    });

    function advance(ms: number) {
      act(() => { vi.advanceTimersByTime(ms); });
    }

    it("has no clocks or ticking timer without a stored control", async () => {
      const ws = await startGame();
      expect(screen.queryByRole("timer")).not.toBeInTheDocument();
      expect(vi.getTimerCount()).toBe(0);
      advance(600_000);
      expect(ws.sent()).toEqual([]);
    });

    it("renders both stored clocks and follows the board orientation", async () => {
      saveClock(SESSION_ID, { control, state: createClock(control) });
      await startGame();
      const white = screen.getByRole("timer", { name: "White clock" });
      const black = screen.getByRole("timer", { name: "Black clock" });
      expect(white).toHaveTextContent("5:00");
      expect(white).toHaveTextContent("Running");
      expect(black).toHaveTextContent("Paused");
      expect(black.compareDocumentPosition(white) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.keyDown(window, { key: "f" });
      const flippedWhite = screen.getByRole("timer", { name: "White clock" });
      const flippedBlack = screen.getByRole("timer", { name: "Black clock" });
      expect(flippedWhite.compareDocumentPosition(flippedBlack) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(flippedWhite).toHaveTextContent("Running");
    });

    it("banks elapsed time and increments once per move, including optimistic echoes", async () => {
      saveClock(SESSION_ID, { control, state: createClock(control) });
      const ws = await startGame();
      advance(10_000);
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("4:50");
      const board = screen.getByTestId("chessboard-container");
      fireEvent.click(square(board, "e2"));
      fireEvent.click(square(board, "e4"));
      expect(loadClock(SESSION_ID)?.state).toMatchObject({
        running: "black", remaining: { white: 293_000, black: 300_000 },
      });
      ws.triggerMessage({
        type: "move", san: "e4",
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
      });
      advance(2_000);
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("4:53");
      ws.triggerMessage({
        type: "move", san: "e5",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      });
      expect(loadClock(SESSION_ID)?.state).toMatchObject({
        running: "white", remaining: { white: 293_000, black: 301_000 },
      });
      fireEvent.keyDown(window, { key: "ArrowLeft" });
      advance(1_000);
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("4:52");
    });

    it("sends one timeout and stops ticking when the player's clock flags", async () => {
      const short = { initialMs: 1_000, incrementMs: 5_000 };
      saveClock(SESSION_ID, { control: short, state: createClock(short) });
      const ws = await startGame();
      advance(1_200);
      expect(ws.sent()).toEqual([{ type: "timeout" }]);
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("0:00.0");
      expect(loadClock(SESSION_ID)?.state.running).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
      advance(10_000);
      expect(ws.sent()).toEqual([{ type: "timeout" }]);
      ws.triggerMessage({ type: "game_over", result: "0-1", reason: "Lost on time" });
      expect(loadClock(SESSION_ID)).toBeNull();
    });

    it("rejects a move after the flag even before the next timer tick", async () => {
      const short = { initialMs: 1_000, incrementMs: 5_000 };
      saveClock(SESSION_ID, { control: short, state: createClock(short) });
      const ws = await startGame();
      vi.setSystemTime(Date.now() + 1_100);
      const board = screen.getByTestId("chessboard-container");
      fireEvent.click(square(board, "e2"));
      fireEvent.click(square(board, "e4"));
      expect(ws.sent()).toEqual([{ type: "timeout" }]);
      expect(loadClock(SESSION_ID)?.state.remaining.white).toBe(0);
    });

    it("pauses and clears a finished session without later sending a timeout", async () => {
      saveClock(SESSION_ID, { control, state: createClock(control) });
      const ws = await startGame();
      advance(10_000);
      ws.triggerMessage({ type: "game_over", result: "1/2-1/2", reason: "Draw by agreement" });
      expect(loadClock(SESSION_ID)).toBeNull();
      const white = screen.getByRole("timer", { name: "White clock" });
      expect(white).toHaveTextContent("Paused");
      advance(600_000);
      expect(white).toHaveTextContent("4:50");
      expect(ws.sent()).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("resumes a stored running clock without resetting time or adding an increment", async () => {
      saveClock(SESSION_ID, {
        control, state: startClock(createClock(control), "white", Date.now() - 60_000),
      });
      await startGame();
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("4:00");
      advance(2_000);
      expect(screen.getByRole("timer", { name: "White clock" })).toHaveTextContent("3:58");
    });

    it("keeps every clock press in a batched HTTP init and times out Black over HTTP", async () => {
      const short = { initialMs: 1_000, incrementMs: 3_000 };
      saveClock(SESSION_ID, { control: short, state: createClock(short) });
      mockSessionDetail({ player_color: "black" });
      const post = vi.spyOn(api, "POST").mockResolvedValueOnce({
        data: { events: [
          { type: "init", fen: START_FEN, turn: "white", initial_moves: [] },
          { type: "move", san: "e4", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1" },
        ] }, error: undefined, response: new Response(),
      }).mockResolvedValue({
        data: { events: [{ type: "game_over", result: "1-0", reason: "Lost on time" }] },
        error: undefined, response: new Response(),
      });
      renderSession();
      await screen.findByText("Black: You");
      act(() => { latestSocket().onerror?.(); });
      await waitFor(() => {
        expect(loadClock(SESSION_ID)?.state).toMatchObject({
          running: "black", remaining: { white: 4_000, black: 1_000 },
        });
      });
      advance(1_200);
      await screen.findByTestId("game-over-banner");
      const timeouts = post.mock.calls.filter(([, options]) =>
        options?.body && "type" in options.body && options.body.type === "timeout"
      );
      expect(timeouts).toHaveLength(1);
      expect(loadClock(SESSION_ID)).toBeNull();
      advance(10_000);
      expect(post).toHaveBeenCalledTimes(2);
    });
  });
});
