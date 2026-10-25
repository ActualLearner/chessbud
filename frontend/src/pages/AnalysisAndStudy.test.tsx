import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnalysisBoard } from "./AnalysisBoard";
import { StudyPlan } from "./StudyPlan";
import { api } from "../api/client";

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

describe("AnalysisBoard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders analysis sandbox and analyzes pasted PGN", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "POST").mockImplementation((path) => {
      if (path === "/api/analysis/evaluate") {
        return Promise.resolve({
          data: {
            fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            turn: "white",
            centipawns: 25,
            mate: null,
            best_move: "e4",
            is_game_over: false,
            lines: [
              { rank: 1, move_san: "e4", uci: "e2e4", pv_san: ["e4", "e5"], centipawns: 25, mate: null },
            ],
          },
          error: undefined,
          response: new Response(),
        });
      }
      return Promise.resolve({
        data: {
          white: "Hero",
          black: "Villain",
          event: "Casual",
          opening: "Italian",
          eco: "C50",
          result: "1-0",
          initial_fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          accuracy_white: 95.0,
          accuracy_black: 82.0,
          classification_counts: { best: 2, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
          moves: [
            {
              ply: 1,
              san: "e4",
              fen_before: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
              fen_after: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
              centipawns: 25,
              mate: null,
              best_move: "e4",
              cp_loss: 0,
              classification: "best",
            },
          ],
        },
        error: undefined,
        response: new Response(),
      });
    });

    renderWithQuery(<AnalysisBoard />);

    expect(screen.getByText("Analysis Board")).toBeInTheDocument();
    expect(await screen.findByText(/#1 e4/i)).toBeInTheDocument();

    const pgnBox = screen.getByLabelText(/Paste PGN for analysis/i);
    await user.type(pgnBox, "1. e4 1-0");
    await user.click(screen.getByRole("button", { name: /^Analyze PGN$/i }));

    expect(await screen.findByText(/Hero vs Villain/i)).toBeInTheDocument();
  });
});

describe("StudyPlan", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders weekly tasks, level progress, and toggles completion", async () => {
    const user = userEvent.setup();
    vi.spyOn(api, "GET").mockResolvedValue({
      data: {
        total_xp: 120,
        level: 1,
        xp_to_next_level: 130,
        streak_days: 2,
        completed_tasks_count: 1,
        completion_pct: 14.3,
        diagnostic_summary: "Primary priority: Endgame Conversion.",
        tasks: [
          {
            id: "t-1",
            day_index: 1,
            task_type: "sparring",
            title: "Weakness Sparring: Endgame",
            description: "Convert extra pawn advantages.",
            focus_area: "Endgame",
            target_route: "/sparring?mode=weakness_targeting",
            xp_reward: 75,
            completed: false,
            completed_at: null,
          },
        ],
      },
      error: undefined,
      response: new Response(),
    });

    const postSpy = vi.spyOn(api, "POST").mockResolvedValue({
      data: {
        task: {
          id: "t-1",
          day_index: 1,
          task_type: "sparring",
          title: "Weakness Sparring: Endgame",
          description: "Convert extra pawn advantages.",
          focus_area: "Endgame",
          target_route: "/sparring?mode=weakness_targeting",
          xp_reward: 75,
          completed: true,
          completed_at: "2026-12-05T00:00:00Z",
        },
        total_xp: 195,
        level: 1,
        streak_days: 3,
        completion_pct: 100.0,
      },
      error: undefined,
      response: new Response(),
    });

    renderWithQuery(<StudyPlan />);

    expect(await screen.findByText("Level 1")).toBeInTheDocument();
    expect(screen.getByText("Weakness Sparring: Endgame")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Mark Day 1 complete/i }));
    expect(postSpy).toHaveBeenCalledWith("/api/study/tasks/{task_id}/toggle", {
      params: { path: { task_id: "t-1" } },
    });
  });
});
