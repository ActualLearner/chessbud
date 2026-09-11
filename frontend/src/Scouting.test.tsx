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
      "/sparring?mode=opponent_informed&scouting_report_id=report-123&opponent_submode=against_weaknesses"
    );

    const strongBtn = screen.getByRole("button", { name: /Practice Against Their Strengths/i });
    await user.click(strongBtn);
    expect(mockNavigate).toHaveBeenCalledWith(
      "/sparring?mode=opponent_informed&scouting_report_id=report-123&opponent_submode=against_strengths"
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

  it("does not call API when submitted with empty username", async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, "POST");

    renderScouting();

    const scoutBtn = screen.getByRole("button", { name: "Scout Opponent" });
    expect(scoutBtn).toBeDisabled();

    await user.click(scoutBtn);
    expect(postSpy).not.toHaveBeenCalled();
  });

  it("displays matchup_summary text in Director strategy section", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: { report_id: "report-summary-test" },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        report_id: "report-summary-test",
        confidence_score: "high",
        report: {
          scouted_username: "TacticalOpponent",
          scouted_platform: "lichess",
          total_scouted_games: 70,
          confidence_score: "high",
          repertoire: { white: [], black: [] },
          weaknesses: [],
          head_to_head: {
            scouted_win_rate: 45,
            player_win_rate: 55,
            draw_rate: 0,
            total_games: 4,
          },
          matchup_summary: "Director Advice: Pin the f6 knight and push central pawns.",
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderScouting();

    await user.type(screen.getByLabelText("Opponent Username"), "TacticalOpponent");
    await user.click(screen.getByRole("button", { name: "Scout Opponent" }));

    expect(
      await screen.findByText("Director Advice: Pin the f6 knight and push central pawns.")
    ).toBeInTheDocument();
  });

  it("shows low confidence warning when scouted player has fewer than 20 games", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "POST").mockResolvedValueOnce({
      data: { report_id: "report-few-games" },
      error: undefined,
      response: new Response(),
    });

    vi.spyOn(api, "GET").mockResolvedValueOnce({
      data: {
        report_id: "report-few-games",
        confidence_score: "low",
        report: {
          scouted_username: "NewPlayer123",
          scouted_platform: "chessdotcom",
          total_scouted_games: 7,
          confidence_score: "low",
          repertoire: { white: [], black: [] },
          weaknesses: [],
          head_to_head: {
            scouted_win_rate: 0,
            player_win_rate: 0,
            draw_rate: 0,
            total_games: 0,
          },
          matchup_summary: "Insufficient data for detailed matchup strategy.",
        },
      },
      error: undefined,
      response: new Response(),
    });

    renderScouting();

    await user.type(screen.getByLabelText("Opponent Username"), "NewPlayer123");
    await user.click(screen.getByRole("button", { name: "Scout Opponent" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Low Confidence Warning: Fewer than 20 games were found for NewPlayer123/i);
    expect(alert).toHaveTextContent(/assessments may be incomplete or inaccurate/i);
  });
});

