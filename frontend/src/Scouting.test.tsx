import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Scouting } from "./pages/Scouting";
import { api } from "./api/client";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderScouting() {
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
        <Scouting />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Scouting Page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
  });

  it("renders the opponent scouting form", () => {
    renderScouting();
    expect(screen.getByRole("heading", { name: "Opponent Scouting" })).toBeInTheDocument();
    expect(screen.getByLabelText("Opponent Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Platform")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scout Opponent" })).toBeInTheDocument();
  });

  it("scouts opponent and displays report, repertoire, weaknesses, and low confidence warning", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: { report_id: "report-123" },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        report_id: "report-123",
        confidence_score: "low",
        report: {
          scouted_username: "ScoutedRival",
          scouted_platform: "chessdotcom",
          total_scouted_games: 8,
          confidence_score: "low",
          repertoire: {
            white: [
              { eco: "C50", name: "Italian Game", count: 5, win_rate: 60 },
            ],
            black: [
              { eco: "B01", name: "Scandinavian Defense", count: 3, win_rate: 33 },
            ],
          },
          weaknesses: [
            {
              category: "Tactical Pressure",
              title: "Vulnerable to sharp counterattacks",
              metric: "Suboptimal conversion",
              description: "Engine analysis shows drop in accuracy during sharp counterplay.",
              focus_area: "Sharp Tactical Lines",
            },
          ],
          head_to_head: {
            scouted_win_rate: 40,
            player_win_rate: 50,
            draw_rate: 10,
            total_games: 10,
          },
          matchup_summary: "Exploit their Scandinavian Defense and counterattack vigorously.",
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderScouting();

    await user.type(screen.getByLabelText("Opponent Username"), "ScoutedRival");
    await user.click(screen.getByRole("button", { name: "Scout Opponent" }));

    await waitFor(() => {
      expect(screen.getByText(/Report: ScoutedRival/)).toBeInTheDocument();
    });

    // Verify low confidence alert is present
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Low Confidence Warning: Fewer than 20 games were found"
    );

    // Verify Repertoire
    expect(screen.getByText("Italian Game")).toBeInTheDocument();
    expect(screen.getByText("Scandinavian Defense")).toBeInTheDocument();

    // Verify Weakness
    expect(screen.getByText("Vulnerable to sharp counterattacks")).toBeInTheDocument();
    expect(screen.getByText(/Sharp Tactical Lines/)).toBeInTheDocument();

    // Verify Matchup Summary
    expect(
      screen.getByText("Exploit their Scandinavian Defense and counterattack vigorously.")
    ).toBeInTheDocument();

    // Verify Head-to-Head
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("Your Win Rate")).toBeInTheDocument();

    // Test sparring buttons
    const weakBtn = screen.getByRole("button", { name: /Spar Against Their Weaknesses/i });
    await user.click(weakBtn);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/sparring?mode=weakness_targeting&focus=Sharp%20Tactical%20Lines"
    );

    const strongBtn = screen.getByRole("button", { name: /Practice Against Their Strengths/i });
    await user.click(strongBtn);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/sparring?mode=strength_testing&focus=Italian%20Game"
    );
  });

  it("does not show low confidence alert when confidence is moderate", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: { report_id: "report-456" },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        report_id: "report-456",
        confidence_score: "moderate",
        report: {
          scouted_username: "SolidPlayer",
          scouted_platform: "lichess",
          total_scouted_games: 35,
          confidence_score: "moderate",
          repertoire: { white: [], black: [] },
          weaknesses: [],
          head_to_head: {
            scouted_win_rate: 50,
            player_win_rate: 50,
            draw_rate: 0,
            total_games: 2,
          },
          matchup_summary: "Solid all-around opponent.",
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderScouting();

    await user.type(screen.getByLabelText("Opponent Username"), "SolidPlayer");
    await user.click(screen.getByRole("button", { name: "Scout Opponent" }));

    await waitFor(() => {
      expect(screen.getByText(/Report: SolidPlayer/)).toBeInTheDocument();
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("confidence-badge")).toHaveTextContent("MODERATE");
  });
});
