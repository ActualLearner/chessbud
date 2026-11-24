import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { ContinueGames } from "./ContinueGames";
import { formatTimeAgo } from "../utils/time";

function session(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    mode: "freeform",
    relative_difficulty: 0,
    player_color: "white",
    result: null,
    move_count: 4,
    current_fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
    created_at: new Date().toISOString(),
    ended_at: null,
    ...overrides,
  };
}

function renderStrip(data: unknown[]) {
  const spy = vi.spyOn(api, "GET").mockResolvedValue({
    data,
    error: undefined,
    response: new Response(),
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ContinueGames limit={2} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return spy;
}

describe("ContinueGames", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks only for active sessions and links to each game", async () => {
    const spy = renderStrip([
      session("aaaa", { opening_name: "Italian Game" }),
      session("bbbb", { current_fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1" }),
      session("cccc"),
    ]);

    expect(await screen.findByText("Italian Game")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith("/api/sparring/sessions", { params: { query: { status: "active" } } });
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/sparring/aaaa", "/sparring/bbbb"]);
    expect(screen.getByText("1 more unfinished")).toBeInTheDocument();
    expect(screen.getByText("Engine to move")).toBeInTheDocument();
    expect(screen.getByText("Your move")).toBeInTheDocument();
    expect(screen.getAllByTestId("mini-board")).toHaveLength(2);
  });

  it("renders nothing when there are no unfinished games", async () => {
    renderStrip([]);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("region", { name: "Continue playing" })).not.toBeInTheDocument();
  });
});

describe("formatTimeAgo", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  it("formats minutes, hours and days", () => {
    expect(formatTimeAgo("2026-11-10T11:59:50Z", now)).toBe("just now");
    expect(formatTimeAgo("2026-11-10T11:45:00Z", now)).toBe("15 min ago");
    expect(formatTimeAgo("2026-11-10T09:00:00Z", now)).toBe("3 h ago");
    expect(formatTimeAgo("2026-11-07T12:00:00Z", now)).toBe("3 d ago");
  });
  it("returns an empty string for invalid dates", () => {
    expect(formatTimeAgo("nope", now)).toBe("");
  });
});
