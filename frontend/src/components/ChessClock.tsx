import { formatClock, type ClockSide } from "../utils/clock";

interface ChessClockProps {
  side: ClockSide;
  remainingMs: number;
  running: boolean;
}

export function ChessClock({ side, remainingMs, running }: ChessClockProps) {
  const lowTime = remainingMs < 20_000;
  return (
    <div
      role="timer"
      aria-label={`${side === "white" ? "White" : "Black"} clock`}
      aria-live="off"
      data-running={running}
      data-low-time={lowTime}
      className="chess-clock"
    >
      <span className="sr-only">
        {remainingMs <= 0 ? "Flagged. " : running ? "Running. " : "Paused. "}
        {lowTime && "Low time. "}
      </span>
      {formatClock(remainingMs)}
    </div>
  );
}
