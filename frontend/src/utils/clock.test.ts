import { beforeEach, describe, expect, it } from "vitest";
import {
  clearClock,
  createClock,
  formatClock,
  isFlagged,
  loadClock,
  pauseClock,
  pressClock,
  saveClock,
  startClock,
  timeControlFromId,
  timeLeft,
} from "./clock";

const BLITZ = { initialMs: 5 * 60_000, incrementMs: 3_000 };

describe("clock model", () => {
  it("runs only the side that is to move", () => {
    let c = startClock(createClock(BLITZ), "white", 0);
    expect(timeLeft(c, "white", 10_000)).toBe(290_000);
    expect(timeLeft(c, "black", 10_000)).toBe(300_000);
    c = pressClock(c, "white", 10_000);
    expect(c.running).toBe("black");
    // White banked 290s plus the 3s increment.
    expect(timeLeft(c, "white", 20_000)).toBe(293_000);
    expect(timeLeft(c, "black", 20_000)).toBe(290_000);
  });

  it("pauses and resumes without losing time", () => {
    let c = startClock(createClock(BLITZ), "black", 1_000);
    c = pauseClock(c, 6_000);
    expect(c.running).toBeNull();
    expect(timeLeft(c, "black", 60_000)).toBe(295_000);
    c = startClock(c, "black", 60_000);
    expect(timeLeft(c, "black", 61_000)).toBe(294_000);
  });

  it("flags at zero and gives no increment after the flag", () => {
    let c = startClock(createClock({ initialMs: 1_000, incrementMs: 5_000 }), "white", 0);
    expect(isFlagged(c, "white", 999)).toBe(false);
    expect(isFlagged(c, "white", 1_000)).toBe(true);
    c = pressClock(c, "white", 2_000);
    expect(c.remaining.white).toBe(0);
  });
});

describe("formatClock", () => {
  it("formats minutes, hours and tenths", () => {
    expect(formatClock(300_000)).toBe("5:00");
    expect(formatClock(61_500)).toBe("1:02");
    expect(formatClock(3_723_000)).toBe("1:02:03");
    expect(formatClock(9_450)).toBe("0:09.4");
    expect(formatClock(-5)).toBe("0:00.0");
  });
});

describe("presets and storage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("looks up presets by id", () => {
    expect(timeControlFromId("15+10")).toEqual({ initialMs: 900_000, incrementMs: 10_000 });
    expect(timeControlFromId("none")).toBeNull();
    expect(timeControlFromId("bogus")).toBeNull();
  });

  it("saves, loads and clears a session clock", () => {
    const stored = { control: BLITZ, state: createClock(BLITZ) };
    saveClock("s1", stored);
    expect(loadClock("s1")).toEqual(stored);
    clearClock("s1");
    expect(loadClock("s1")).toBeNull();
  });

  it("ignores corrupted entries", () => {
    localStorage.setItem("chessbud_clock_s2", "{not json");
    expect(loadClock("s2")).toBeNull();
    localStorage.setItem("chessbud_clock_s3", JSON.stringify({ control: { initialMs: "x" } }));
    expect(loadClock("s3")).toBeNull();
  });
});
