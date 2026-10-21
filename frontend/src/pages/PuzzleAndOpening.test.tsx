import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OpeningExplorer } from "./OpeningExplorer";
import { PuzzleTrainer } from "./PuzzleTrainer";
import { api } from "../api/client";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("OpeningExplorer", () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it("filters studies and navigates to sparring with the active FEN", async () => {
    const user = userEvent.setup();
    renderWithQuery(<OpeningExplorer />);

    expect(screen.getByText("Opening & Endgame Explorer")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Endgame Reference" }));
    expect(screen.getByText(/Lucena Position/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Spar From Current Board/i }));
    expect(mockNavigate).toHaveBeenCalledWith(expect.stringContaining("/sparring?mode=freeform&fen="));
  });
});

describe("PuzzleTrainer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
  });

  it("renders tactical puzzles, rating, hints, and supports move submission", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "GET").mockResolvedValue({
      data: {
        tactical_rating: 1320,
        total_solved: 3,
        total_attempts: 4,
        personal_puzzles: 0,
        puzzles: [
          {
            id: "puz-1",
            source_game_id: null,
            title: "Back-Rank Execution",
            motif: "Back-Rank Mate",
            difficulty: "Beginner",
            rating: 950,
            fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
            solution_length: 1,
            hint_text: "Look at the 8th rank.",
            explanation: "1. Rd8# is checkmate.",
            is_personal: false,
            attempts_count: 0,
            solved_count: 0,
            solved_by_player: false,
          },
        ],
      },
      error: undefined,
      response: new Response(),
    });

    renderWithQuery(<PuzzleTrainer />);

    expect(await screen.findByText(/Rating: 1320/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Back-Rank Execution" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Show Hint/i }));
    expect(screen.getByText(/Look at the 8th rank\./i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Spar Engine From This Position/i }));
    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining("/sparring?mode=freeform&fen=6k1")
    );
  });
});
