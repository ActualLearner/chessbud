import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AnalyticsCharts } from "./AnalyticsCharts";
import { EvalBar, EvalSparkline } from "./EvalBar";
import { formatEvalLabel } from "../utils/eval";

describe("AnalyticsCharts", () => {
  it("renders nothing when all metrics are empty", () => {
    const { container } = render(<AnalyticsCharts />);
    expect(container.firstChild).toBeNull();
  });

  it("renders W/D/L bar, calibrated Elo, openings, phases, and tactical motifs", () => {
    render(
      <AnalyticsCharts
        estimatedElo={1685}
        winCount={12}
        drawCount={3}
        lossCount={5}
        openingBreakdown={[
          {
            eco: "B90",
            opening: "Sicilian Defense: Najdorf",
            color: "black",
            games: 10,
            wins: 7,
            draws: 1,
            losses: 2,
            win_rate: 70,
          },
        ]}
        phaseStats={[
          { phase: "opening", games: 20, wins: 14, draws: 2, losses: 4, win_rate: 70 },
          { phase: "endgame", games: 8, wins: 4, draws: 1, losses: 3, win_rate: 50 },
        ]}
        endgameSubtypes={[{ subtype: "rook", games: 5, wins: 3, win_rate: 60 }]}
        tacticalMotifs={{ hanging_piece_missed: 4, positions_with_pin: 9 }}
      />
    );

    expect(screen.getByTestId("analytics-charts")).toBeInTheDocument();
    expect(screen.getByText(/Calibrated Rating: 1685/i)).toBeInTheDocument();
    expect(screen.getByText(/Wins: 12 \(60%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Sicilian Defense/i)).toBeInTheDocument();
    expect(screen.getByText(/70% win/i)).toBeInTheDocument();
    expect(screen.getByText(/Hanging Pieces Missed/i)).toBeInTheDocument();
  });
});

describe("EvalBar and EvalSparkline", () => {
  it("formats centipawns and mate scores consistently", () => {
    expect(formatEvalLabel(145, null)).toBe("+1.5");
    expect(formatEvalLabel(-80, null)).toBe("-0.8");
    expect(formatEvalLabel(3, null)).toBe("0.0");
    expect(formatEvalLabel(null, 2)).toBe("+M2");
    expect(formatEvalLabel(null, -3)).toBe("-M3");
  });

  it("renders EvalBar and interactive EvalSparkline", () => {
    const onSelect = vi.fn();
    render(
      <div>
        <EvalBar centipawns={220} mate={null} />
        <EvalSparkline
          selectedPly={1}
          onSelectPly={onSelect}
          points={[
            { ply: 1, san: "e4", centipawns: 25, mate: null, classification: "best" },
            { ply: 2, san: "f6", centipawns: 450, mate: null, classification: "blunder" },
          ]}
        />
      </div>
    );

    expect(screen.getByTestId("eval-bar")).toHaveTextContent("+2.2");
    const circles = document.querySelectorAll("circle");
    expect(circles.length).toBeGreaterThanOrEqual(2);
    const secondCircle = circles[1];
    expect(secondCircle).toBeDefined();
    if (secondCircle) {
      fireEvent.click(secondCircle);
    }
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});
