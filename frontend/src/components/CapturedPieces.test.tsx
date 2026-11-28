import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CapturedPieces } from "./CapturedPieces";

const FEN = "r1bqkbnr/ppp2ppp/8/8/8/8/PPP1PPPP/RNBQKBNR w KQkq - 0 5";

describe("CapturedPieces", () => {
  it("shows the pieces a side has taken and its lead", () => {
    render(<CapturedPieces fen={FEN} side="white" />);
    const row = screen.getByTestId("captured-by-white");
    expect(row.querySelectorAll("svg")).toHaveLength(3);
    expect(row).toHaveTextContent("+4");
  });

  it("omits the lead for the side that is behind", () => {
    render(<CapturedPieces fen={FEN} side="black" />);
    const row = screen.getByTestId("captured-by-black");
    expect(row.querySelectorAll("svg")).toHaveLength(1);
    expect(row).not.toHaveTextContent("+");
  });
});
