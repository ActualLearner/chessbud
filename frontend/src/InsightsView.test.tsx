import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { InsightsView } from "./components/InsightsView";
import { api } from "./api/client";
import type { components } from "./api/schema";

type DataSourcePublic = components["schemas"]["DataSourcePublic"];
type InsightsResponse = components["schemas"]["InsightsResponse"];

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderInsights(sources: DataSourcePublic[] = []) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <InsightsView sources={sources} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("InsightsView", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
  });

  it("displays prominent low confidence notice when fewer than 20 games analyzed", async () => {
    const mockData: InsightsResponse = {
      confidence_score: "Low",
      total_games: 5,
      estimated_elo: 1450,
      win_count: 1,
      loss_count: 4,
      draw_count: 0,
      opening_breakdown: [],
      phase_stats: [],
      endgame_subtypes: [],
      tactical_motifs: {},
      time_controls: [],
      habits: null,
      strengths: [],
      weaknesses: [],
      suggestions: ["Play more games to unlock tailored Director guidance."],
    };

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: mockData,
      error: undefined,
      response: new Response(),
    });

    renderInsights([]);

    expect(
      await screen.findByText(/fewer than 20 games analyzed/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId("confidence-badge")).toHaveTextContent("Confidence: Low");
    expect(screen.getByText("Play more games to unlock tailored Director guidance.")).toBeInTheDocument();
  });

  it("renders strengths/weaknesses matrix and triggers sparring CTAs", async () => {
    const user = userEvent.setup();
    const mockData: InsightsResponse = {
      confidence_score: "High",
      total_games: 75,
      estimated_elo: 1650,
      win_count: 42,
      loss_count: 23,
      draw_count: 10,
      opening_breakdown: [],
      phase_stats: [],
      endgame_subtypes: [],
      tactical_motifs: {},
      time_controls: [],
      habits: null,
      strengths: [
        {
          id: "s-1",
          category: "Opening",
          title: "Sicilian Defense Excellence",
          description: "High win rate as Black in Sicilian positions.",
          metric: "70.0% win rate across 20 games",
          focus_area: "Sicilian Defense",
        },
      ],
      weaknesses: [
        {
          id: "w-1",
          category: "Opening",
          title: "Caro-Kann Defense Struggle",
          description: "Low win rate when facing Caro-Kann setups.",
          metric: "25.0% win rate across 12 games",
          focus_area: "Caro-Kann Defense",
        },
      ],
      suggestions: [
        "Review Caro-Kann mainline pawn structures.",
        "Maintain current preparation in Sicilian variations.",
      ],
    };

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: mockData,
      error: undefined,
      response: new Response(),
    });

    renderInsights([
      { id: "ds-1", player_id: "p-1", type: "chessdotcom", username: "player1" },
      { id: "ds-2", player_id: "p-1", type: "lichess", username: "player2" },
    ]);

    expect(await screen.findByText("Sicilian Defense Excellence")).toBeInTheDocument();
    expect(screen.getByText("Caro-Kann Defense Struggle")).toBeInTheDocument();
    expect(screen.getByText("Confidence: High")).toBeInTheDocument();

    const postSpy = vi.spyOn(api, "POST").mockImplementation((path, init) => {
      if (path === "/api/sparring/sessions") {
        const body = init?.body as { mode: string; focus_area: string };
        const sessId =
          body.mode === "strength_testing" ? "sess-strength-123" : "sess-weakness-456";
        return Promise.resolve({
          data: {
            session_id: sessId,
          },
          error: undefined,
          response: new Response(),
        });
      }
      return Promise.resolve({
        data: undefined,
        error: undefined,
        response: new Response(),
      });
    });

    const testStrengthBtn = screen.getByRole("button", { name: /Test This Strength/i });
    const sparWeaknessBtn = screen.getByRole("button", { name: /Spar Against This Weakness/i });

    await user.click(testStrengthBtn);
    expect(postSpy).toHaveBeenCalledTimes(1);
    const firstCall = postSpy.mock.calls[0];
    expect(firstCall?.[0]).toBe("/api/sparring/sessions");
    const firstBody = firstCall?.[1]?.body as { mode: string; focus_area: string };
    expect(firstBody.mode).toBe("strength_testing");
    expect(firstBody.focus_area).toBe("Sicilian Defense");
    expect(mockNavigate).toHaveBeenCalledWith("/sparring/sess-strength-123");

    await user.click(sparWeaknessBtn);
    expect(postSpy).toHaveBeenCalledTimes(2);
    const secondCall = postSpy.mock.calls[1];
    expect(secondCall?.[0]).toBe("/api/sparring/sessions");
    const secondBody = secondCall?.[1]?.body as { mode: string; focus_area: string };
    expect(secondBody.mode).toBe("weakness_targeting");
    expect(secondBody.focus_area).toBe("Caro-Kann Defense");
    expect(mockNavigate).toHaveBeenCalledWith("/sparring/sess-weakness-456");
  });

  it("filters by data source when toggled", async () => {
    const user = userEvent.setup();
    const mockData: InsightsResponse = {
      confidence_score: "Moderate",
      total_games: 35,
      estimated_elo: 1520,
      win_count: 16,
      loss_count: 15,
      draw_count: 4,
      opening_breakdown: [],
      phase_stats: [],
      endgame_subtypes: [],
      tactical_motifs: {},
      time_controls: [],
      habits: null,
      strengths: [],
      weaknesses: [],
      suggestions: [],
    };

    const getSpy = vi.spyOn(api, "GET").mockResolvedValue({
      data: mockData,
      error: undefined,
      response: new Response(),
    });

    renderInsights([
      { id: "ds-1", player_id: "p-1", type: "chessdotcom", username: "player1" },
      { id: "ds-2", player_id: "p-1", type: "lichess", username: "player2" },
    ]);

    await screen.findByText("Insights & Analysis");
    const summary = screen.getByText("Filter Data Sources");
    await user.click(summary);

    const checkbox = screen.getByLabelText(/Chess.com/i);
    await user.click(checkbox);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/api/profile/insights",
        expect.objectContaining({
          params: {
            query: {
              sources: "ds-2",
            },
          },
        })
      );
    });
  });

  it("does not render low confidence notice when confidence is High", async () => {
    const mockData: InsightsResponse = {
      confidence_score: "High",
      total_games: 85,
      estimated_elo: 1700,
      win_count: 50,
      loss_count: 25,
      draw_count: 10,
      opening_breakdown: [],
      phase_stats: [],
      endgame_subtypes: [],
      tactical_motifs: {},
      time_controls: [],
      habits: null,
      strengths: [],
      weaknesses: [],
      suggestions: [],
    };

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: mockData,
      error: undefined,
      response: new Response(),
    });

    renderInsights([]);

    expect(await screen.findByText("Confidence: High")).toBeInTheDocument();
    expect(screen.queryByTestId("low-confidence-notice")).not.toBeInTheDocument();
    expect(screen.queryByText(/fewer than 20 games analyzed/i)).not.toBeInTheDocument();
  });

  it("renders no weakness sparring CTAs when weaknesses list is empty", async () => {
    const mockData: InsightsResponse = {
      confidence_score: "High",
      total_games: 50,
      estimated_elo: 1600,
      win_count: 25,
      loss_count: 15,
      draw_count: 10,
      opening_breakdown: [],
      phase_stats: [],
      endgame_subtypes: [],
      tactical_motifs: {},
      time_controls: [],
      habits: null,
      strengths: [],
      weaknesses: [],
      suggestions: [],
    };

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: mockData,
      error: undefined,
      response: new Response(),
    });

    renderInsights([]);

    expect(
      await screen.findByText("No clear weaknesses identified yet.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Spar Against This Weakness/i })
    ).not.toBeInTheDocument();
  });

  it("displays loading state while fetching insights", () => {
    // Return pending promise
    vi.spyOn(api, "GET").mockReturnValue(new Promise(() => {}));

    renderInsights([]);

    expect(
      screen.getByText(/Analyzing games and generating insights.../i)
    ).toBeInTheDocument();
  });
});

