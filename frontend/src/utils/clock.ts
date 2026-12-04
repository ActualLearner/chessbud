export type ClockSide = "white" | "black";

export interface TimeControl {
  /** Starting time per side, in milliseconds. */
  initialMs: number;
  /** Added to a side's clock after it moves, in milliseconds. */
  incrementMs: number;
}

export interface ClockState {
  remaining: Record<ClockSide, number>;
  /** Side whose clock is running, or null when paused/not started. */
  running: ClockSide | null;
  /** Timestamp (ms) when the running side's clock last started. */
  since: number | null;
  increment: number;
}

export const TIME_CONTROL_PRESETS: { id: string; label: string; control: TimeControl | null }[] = [
  { id: "none", label: "No clock", control: null },
  { id: "5+3", label: "5 | 3 Blitz", control: { initialMs: 5 * 60_000, incrementMs: 3_000 } },
  { id: "10+0", label: "10 | 0 Rapid", control: { initialMs: 10 * 60_000, incrementMs: 0 } },
  { id: "15+10", label: "15 | 10 Rapid", control: { initialMs: 15 * 60_000, incrementMs: 10_000 } },
  { id: "30+0", label: "30 | 0 Classical", control: { initialMs: 30 * 60_000, incrementMs: 0 } },
];

export function timeControlFromId(id: string | null | undefined): TimeControl | null {
  return TIME_CONTROL_PRESETS.find((p) => p.id === id)?.control ?? null;
}

export function createClock(control: TimeControl): ClockState {
  return {
    remaining: { white: control.initialMs, black: control.initialMs },
    running: null,
    since: null,
    increment: control.incrementMs,
  };
}

/** Time left for a side at `now`, never below zero. */
export function timeLeft(state: ClockState, side: ClockSide, now: number): number {
  const base = state.remaining[side];
  if (state.running !== side || state.since === null) return Math.max(0, base);
  return Math.max(0, base - (now - state.since));
}

/** Start (or restart) the given side's clock without touching the other. */
export function startClock(state: ClockState, side: ClockSide, now: number): ClockState {
  return { ...pauseClock(state, now), running: side, since: now };
}

/** Stop the running clock, banking the elapsed time. */
export function pauseClock(state: ClockState, now: number): ClockState {
  if (!state.running || state.since === null) return { ...state, running: null, since: null };
  const side = state.running;
  return {
    ...state,
    remaining: { ...state.remaining, [side]: timeLeft(state, side, now) },
    running: null,
    since: null,
  };
}

/**
 * The side `mover` just moved: bank its time, add the increment, and start the
 * opponent's clock. A move made after the flag fell earns no increment.
 */
export function pressClock(state: ClockState, mover: ClockSide, now: number): ClockState {
  const paused = pauseClock(state, now);
  const left = paused.remaining[mover];
  const opponent: ClockSide = mover === "white" ? "black" : "white";
  return {
    ...paused,
    remaining: { ...paused.remaining, [mover]: left > 0 ? left + state.increment : 0 },
    running: opponent,
    since: now,
  };
}

export function isFlagged(state: ClockState, side: ClockSide, now: number): boolean {
  return timeLeft(state, side, now) <= 0;
}

/** "5:00", "1:02:03", or tenths under ten seconds ("0:09.4"). */
export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const tenths = Math.floor(clamped / 100);
    return `0:0${String(Math.floor(tenths / 10))}.${String(tenths % 10)}`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${String(hours)}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${String(minutes)}:${ss}`;
}

const STORAGE_PREFIX = "chessbud_clock_";

export interface StoredClock {
  control: TimeControl;
  state: ClockState;
}

export function saveClock(sessionId: string, value: StoredClock): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + sessionId, JSON.stringify(value));
  } catch {
    // Clock still works in memory.
  }
}

export function loadClock(sessionId: string): StoredClock | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + sessionId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredClock>;
    const control = parsed.control;
    const state = parsed.state;
    if (
      !control ||
      typeof control.initialMs !== "number" ||
      typeof control.incrementMs !== "number" ||
      !state ||
      typeof state.remaining.white !== "number" ||
      typeof state.remaining.black !== "number"
    ) {
      return null;
    }
    return { control, state };
  } catch {
    return null;
  }
}

export function clearClock(sessionId: string): void {
  try {
    localStorage.removeItem(STORAGE_PREFIX + sessionId);
  } catch {
    // Nothing to clear.
  }
}
