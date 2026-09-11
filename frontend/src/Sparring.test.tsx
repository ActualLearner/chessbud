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
            relative_difficulty: 0,
            pre_game_prompt: null,
            mid_game_prompting_enabled: true,
            player_color: "white",
          },
        }
      );
      expect(mockNavigate).toHaveBeenCalledWith("/sparring/11111111-2222-3333-4444-555555555555");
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

    expect(await screen.findByTestId("game-over-banner")).toBeInTheDocument();
    expect(screen.getByText(/Game Over: Resignation/i)).toBeInTheDocument();
    expect(screen.getByText("0-1")).toBeInTheDocument();
  });
});
