import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GameReview } from "./GameReview";
import { api } from "../api/client";

function renderGameReview(gameId = "g-1") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/games/${gameId}`]}>
        <Routes>
          <Route path="/games/:gameId" element={<GameReview />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("GameReview", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders move-by-move review, accuracies, and move classification on selection", async () => {
    const user = userEvent.setup();

    vi.spyOn(api, "GET").mockImplementation((path) => {
      if (path === "/api/profile/games/{game_id}") {
        return Promise.resolve({
          data: {
            id: "g-1",
            source_type: "lichess",
            opening_eco: "C20",
            opening_name: "King's Pawn Game",
            player_color: "white",
            player_elo: 1580,
            result: "0-1",
            played_at: "2026-10-01T12:00:00Z",
            move_count: 2,
            pgn: "1. f3 e5 2. g4 Qh4# 0-1",
            moves: ["f3", "e5", "g4", "Qh4#"],
            tactical_motifs: { hanging_piece_missed: 1 },
          },
          error: undefined,
          response: new Response(),
        });
      }
      return Promise.resolve({
        data: {
          game_id: "g-1",
          accuracy_white: 32.5,
          accuracy_black: 98.0,
          moves: [
            {
              ply: 1,
              san: "f3",
              fen_before: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
              fen_after: "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
              centipawns: -95,
              mate: null,
              best_move: "e4",
              cp_loss: 95,
              classification: "inaccuracy",
            },
            {
              ply: 2,
              san: "e5",
              fen_before: "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
              fen_after: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
              centipawns: -110,
              mate: null,
              best_move: "e5",
              cp_loss: 0,
              classification: "best",
            },
            {
              ply: 3,
              san: "g4",
              fen_before: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
              fen_after: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
              centipawns: null,
              mate: -1,
              best_move: "d4",
              cp_loss: 500,
              classification: "blunder",
            },
            {
              ply: 4,
              san: "Qh4#",
              fen_before: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
              fen_after: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
              centipawns: null,
              mate: -1,
              best_move: "Qh4#",
              cp_loss: 0,
              classification: "best",
            },
          ],
        },
        error: undefined,
        response: new Response(),
      });
    });

    renderGameReview("g-1");

    expect(await screen.findByText("King's Pawn Game")).toBeInTheDocument();
    expect(await screen.findByText("32.5%")).toBeInTheDocument();
    expect(screen.getByText("98%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "g4" }));
    expect(screen.getByText("blunder")).toBeInTheDocument();
    expect(screen.getByText(/Engine preference before move: d4/i)).toBeInTheDocument();
  });
});
