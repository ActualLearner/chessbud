import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChessClock } from "./ChessClock";

describe("ChessClock", () => {
  it("labels the side, formats the time and exposes whether it is running", () => {
    const { rerender } = render(<ChessClock side="white" remainingMs={300_000} running />);
    const clock = screen.getByRole("timer", { name: "White clock" });
    expect(clock).toHaveTextContent("5:00");
    expect(clock).toHaveTextContent("Running");
    expect(clock).toHaveAttribute("aria-live", "off");

    rerender(<ChessClock side="white" remainingMs={62_000} running={false} />);
    expect(clock).toHaveTextContent("1:02");
    expect(clock).toHaveTextContent("Paused");
  });

  it("marks time below twenty seconds and shows tenths near a flag", () => {
    const { rerender } = render(<ChessClock side="black" remainingMs={20_000} running />);
    const clock = screen.getByRole("timer", { name: "Black clock" });
    expect(clock).toHaveAttribute("data-low-time", "false");

    rerender(<ChessClock side="black" remainingMs={19_900} running />);
    expect(clock).toHaveAttribute("data-low-time", "true");
    expect(clock).toHaveTextContent("Low time");

    rerender(<ChessClock side="black" remainingMs={9_400} running />);
    expect(clock).toHaveTextContent("0:09.4");

    rerender(<ChessClock side="black" remainingMs={0} running={false} />);
    expect(clock).toHaveTextContent("Flagged");
    expect(clock).toHaveTextContent("0:00.0");
  });
});
