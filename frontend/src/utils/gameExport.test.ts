import { describe, expect, it } from "vitest";
import { analysisUrl, buildPgn, parseMoveParam, pgnFilename } from "./gameExport";
import { DEFAULT_FEN } from "../chess";

const NOW = new Date(2026, 10, 20, 15, 30);

describe("buildPgn", () => {
  it("writes the seven tag roster and the moves", () => {
    const pgn = buildPgn(
      { moves: ["e4", "e5", "Nf3"], headers: { White: "You", Black: "Director Engine" }, result: "*" },
      NOW
    );
    expect(pgn).toContain('[Event "ChessBud game"]');
    expect(pgn).toContain('[Date "2026.11.20"]');
    expect(pgn).toContain('[White "You"]');
    expect(pgn).toContain('[Black "Director Engine"]');
    expect(pgn).toMatch(/1\. e4 e5 2\. Nf3/);
    expect(pgn).not.toContain("SetUp");
  });

  it("adds SetUp and FEN for custom starting positions", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pgn = buildPgn({ moves: ["e4"], startFen: fen }, NOW);
    expect(pgn).toContain('[SetUp "1"]');
    expect(pgn).toContain(`[FEN "${fen}"]`);
  });

  it("stops at the first move that does not replay", () => {
    const pgn = buildPgn({ moves: ["e4", "Ke7", "Nf3"] }, NOW);
    expect(pgn).toContain("1. e4");
    expect(pgn).not.toContain("Nf3");
  });

  it("uses the given result", () => {
    expect(buildPgn({ moves: ["e4"], result: "1/2-1/2" }, NOW)).toContain('[Result "1/2-1/2"]');
  });
});

describe("pgnFilename", () => {
  it("slugifies the parts", () => {
    expect(pgnFilename(["White", "vs Director Engine!"], NOW)).toBe(
      "chessbud-2026-11-20-white-vs-director-engine.pgn"
    );
    expect(pgnFilename([], NOW)).toBe("chessbud-2026-11-20.pgn");
  });
});

describe("analysisUrl / parseMoveParam", () => {
  it("round-trips a move list", () => {
    const url = analysisUrl(DEFAULT_FEN, ["e4", "c5", "Nf3"]);
    expect(url).toBe("/analysis?moves=e4+c5+Nf3");
    const param = new URL(url, "http://x").searchParams.get("moves");
    expect(parseMoveParam(DEFAULT_FEN, param)).toEqual(["e4", "c5", "Nf3"]);
  });

  it("includes a custom FEN", () => {
    expect(analysisUrl("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1")).toContain("fen=");
    expect(analysisUrl(null)).toBe("/analysis");
  });

  it("drops moves after an illegal one", () => {
    expect(parseMoveParam(DEFAULT_FEN, "e4 e5 Qh5 Zz9 Nc6")).toEqual(["e4", "e5", "Qh5"]);
    expect(parseMoveParam(DEFAULT_FEN, null)).toEqual([]);
  });
});
