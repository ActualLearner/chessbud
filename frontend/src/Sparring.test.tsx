import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SparringSetup } from "./pages/SparringSetup";
import { SparringSessionPage } from "./pages/SparringSessionPage";
import { api } from "./api/client";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close() {
    this.onclose?.();
  }

  triggerMessage(data: object) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
  }
}

describe("Sparring Setup & Session", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    MockWebSocket.instances = [];
    vi.stubGlobal("WebSocket", MockWebSocket);
  });

  function renderWithProviders(ui: React.ReactElement, initialEntries = ["/sparring"]) {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={initialEntries}>
          {ui}
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it("renders sparring setup with defaults and deliberate practice tooltip", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SparringSetup />);

    expect(screen.getByRole("heading", { name: /Start a Sparring Session/i })).toBeInTheDocument();
    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    expect(modeSelect).toHaveValue("freeform");

    const midGameCheckbox = screen.getByLabelText(/Enable Mid-Game Prompting/i);
    expect(midGameCheckbox).toBeChecked();

    const tooltipBtn = screen.getByRole("button", { name: /Explain deliberate practice zone/i });
    await user.click(tooltipBtn);

    expect(screen.getByText(/Deliberate Practice Zone:/i)).toBeInTheDocument();
  });

  it("pre-fills mode and focus when query parameters are supplied", () => {
    renderWithProviders(
      <SparringSetup />,
      ["/sparring?mode=Weakness+Targeting&focus=Sicilian%20Defense"]
    );

    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    expect(modeSelect).toHaveValue("weakness_targeting");

    const promptText = screen.getByLabelText(/Pre-Game Prompt/i);
    expect(promptText).toHaveValue("Focus area: Sicilian Defense");
  });

  it("submits setup form and navigates to live sparring session", async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        session_id: "11111111-2222-3333-4444-555555555555",
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(<SparringSetup />);

    await user.click(screen.getByRole("button", { name: /Start Sparring Session/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/sparring/sessions",
        {
          body: {
            mode: "freeform",
            focus_area: null,
            relative_difficulty: 0,
            pre_game_prompt: null,
            mid_game_prompting_enabled: true,
            player_color: "white",
            opening: null,
            scouting_report_id: null,
            opponent_submode: null,
          },
        }
      );
      expect(mockNavigate).toHaveBeenCalledWith("/sparring/11111111-2222-3333-4444-555555555555");
    });
  });

  it("handles weakness targeting mode in SparringSetup with focus param", async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        session_id: "weakness-session-uuid",
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(<SparringSetup />);

    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    await user.selectOptions(modeSelect, "weakness_targeting");

    await user.click(screen.getByRole("button", { name: /Start Sparring Session/i }));

    await waitFor(() => {
      const calls = postSpy.mock.calls;
      expect(calls.length).toBe(1);
      const call = calls[0];
      expect(call?.[0]).toBe("/api/sparring/sessions");
      const body = call?.[1]?.body as { mode: string };
      expect(body.mode).toBe("weakness_targeting");
      expect(mockNavigate).toHaveBeenCalledWith("/sparring/weakness-session-uuid");
    });
  });

  it("connects to WebSocket, receives moves, resigns, and shows game-over state", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        id: "11111111-2222-3333-4444-555555555555",
        player_id: "player-uuid",
        mode: "freeform",
        relative_difficulty: 0,
        pre_game_prompt: null,
        mid_game_prompting_enabled: true,
        player_color: "white",
        pgn: null,
        result: null,
        created_at: new Date().toISOString(),
        ended_at: null,
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(
      <Routes>
        <Route path="/sparring/:sessionId" element={<SparringSessionPage />} />
      </Routes>,
      ["/sparring/11111111-2222-3333-4444-555555555555"]
    );

    expect(await screen.findByRole("heading", { name: /Sparring Session/i })).toBeInTheDocument();
    expect(MockWebSocket.instances.length).toBe(1);
    const ws = MockWebSocket.instances[0];
    if (!ws) throw new Error("WebSocket instance missing");

    // Server sends init
    act(() => {
      ws.triggerMessage({
        type: "init",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        turn: "white",
      });
    });

    // Server sends engine move response
    act(() => {
      ws.triggerMessage({
        type: "move",
        san: "e5",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      });
    });

    expect(await screen.findByText("e5")).toBeInTheDocument();

    // Click Resign button
    const resignBtn = screen.getByRole("button", { name: /Resign/i });
    await user.click(resignBtn);

    expect(ws.sentMessages).toContain(JSON.stringify({ type: "resign" }));

    // Server sends game_over
    act(() => {
      ws.triggerMessage({
        type: "game_over",
        result: "0-1",
        reason: "Resignation",
      });
    });

    expect(screen.getByText("0-1")).toBeInTheDocument();
  });

  it("handles opening drill mode selection, unchecks mid-game prompting, and includes opening in request", async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: {
        session_id: "22222222-3333-4444-5555-666666666666",
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(<SparringSetup />);

    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    await user.selectOptions(modeSelect, "opening_drill");

    expect(screen.getByTestId("opening-picker")).toBeInTheDocument();
    expect(
      screen.getByText(/Mid-Game Prompting is disabled by default in Opening Drill mode/i)
    ).toBeInTheDocument();

    const midGameCheckbox = screen.getByLabelText(/Enable Mid-Game Prompting/i);
    expect(midGameCheckbox).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: /Start Sparring Session/i }));

    await waitFor(() => {
      const calls = postSpy.mock.calls;
      expect(calls.length).toBeGreaterThan(0);
      const call = calls[0];
      expect(call?.[0]).toBe("/api/sparring/sessions");
      const body = call?.[1]?.body as {
        mode: string;
        mid_game_prompting_enabled: boolean;
        opening: { eco: string } | null;
      };
      expect(body.mode).toBe("opening_drill");
      expect(body.mid_game_prompting_enabled).toBe(false);
      expect(body.opening?.eco).toBe("B90");
    });
  });

  it("submits mid-game prompt over WebSocket and displays active steering badge", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        id: "11111111-2222-3333-4444-555555555555",
        player_id: "player-uuid",
        mode: "freeform",
        relative_difficulty: 0,
        pre_game_prompt: null,
        mid_game_prompting_enabled: true,
        player_color: "white",
        pgn: null,
        result: null,
        created_at: new Date().toISOString(),
        ended_at: null,
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(
      <Routes>
        <Route path="/sparring/:sessionId" element={<SparringSessionPage />} />
      </Routes>,
      ["/sparring/11111111-2222-3333-4444-555555555555"]
    );

    expect(await screen.findByRole("heading", { name: /Sparring Session/i })).toBeInTheDocument();
    const ws = MockWebSocket.instances[0];
    if (!ws) throw new Error("WebSocket instance missing");

    const promptInput = await screen.findByLabelText(/Mid-game prompt input/i);
    await user.type(promptInput, "Focus on queenside attack");

    const sendBtn = screen.getByRole("button", { name: /Send Prompt/i });
    await user.click(sendBtn);

    expect(ws.sentMessages).toContain(
      JSON.stringify({ type: "prompt", text: "Focus on queenside attack" })
    );
    expect(promptInput).toHaveValue("");

    act(() => {
      ws.triggerMessage({
        type: "prompt_acknowledged",
        text: "Focus on queenside attack",
      });
    });

    expect(
      await screen.findByText(/Active Steering:/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/"Focus on queenside attack"/i)).toBeInTheDocument();
  });

  it("requests progressive hints, displays in side panel, and resets on move", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        id: "hint-session-uuid",
        player_id: "player-uuid",
        mode: "freeform",
        relative_difficulty: 0,
        pre_game_prompt: null,
        mid_game_prompting_enabled: false,
        player_color: "white",
        pgn: null,
        result: null,
        created_at: new Date().toISOString(),
        ended_at: null,
      },
      error: undefined,
      response: new Response(),
    });

    renderWithProviders(
      <Routes>
        <Route path="/sparring/:sessionId" element={<SparringSessionPage />} />
      </Routes>,
      ["/sparring/hint-session-uuid"]
    );

    expect(await screen.findByRole("heading", { name: /Sparring Session/i })).toBeInTheDocument();
    const ws = MockWebSocket.instances[0];
    if (!ws) throw new Error("WebSocket instance missing");

    const hintBtn = screen.getByTestId("hint-button");
    expect(hintBtn).toHaveTextContent("Request Hint (0/4)");

    // 1. Request Tier 1 hint
    await user.click(hintBtn);
    expect(ws.sentMessages).toContain(JSON.stringify({ type: "hint_request" }));

    act(() => {
      ws.triggerMessage({
        type: "hint",
        tier: 1,
        text: "Control central squares and develop minor pieces.",
      });
    });

    expect(await screen.findByText("Control central squares and develop minor pieces.")).toBeInTheDocument();
    expect(hintBtn).toHaveTextContent("Request Hint (1/4)");

    // 2. Request Tier 2 hint
    await user.click(hintBtn);
    act(() => {
      ws.triggerMessage({
        type: "hint",
        tier: 2,
        text: "Direct attention toward the queenside tension.",
      });
    });

    expect(await screen.findByText("Direct attention toward the queenside tension.")).toBeInTheDocument();
    // Both Tier 1 and Tier 2 remain visible
    expect(screen.getByText("Control central squares and develop minor pieces.")).toBeInTheDocument();
    expect(hintBtn).toHaveTextContent("Request Hint (2/4)");

    // 3. Receive move -> tier resets to 0/4
    act(() => {
      ws.triggerMessage({
        type: "move",
        san: "c4",
        fen: "rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq - 0 1",
      });
    });

    expect(hintBtn).toHaveTextContent("Request Hint (0/4)");
    // Previous hints remain visible in panel
    expect(screen.getByText("Control central squares and develop minor pieces.")).toBeInTheDocument();

    // 4. Escalate to tier 4 -> button disabled
    act(() => {
      ws.triggerMessage({
        type: "hint",
        tier: 4,
        text: "Best move: Nf3. Coordinates forces and seizes central control.",
        move: "Nf3",
      });
    });

    expect(hintBtn).toHaveTextContent("Max Hints Reached (4/4)");
    expect(hintBtn).toBeDisabled();
    expect(screen.getByText(/Best move: Nf3/i)).toBeInTheDocument();
  });
});
