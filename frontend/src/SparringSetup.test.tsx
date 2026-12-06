import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, it, expect, vi } from "vitest";
import { SparringSetup } from "./pages/SparringSetup";
import { api } from "./api/client";
import * as clock from "./utils/clock";

function renderSparringSetup(initialEntries: string[] = ["/sparring"]) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>
        <SparringSetup />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("SparringSetup Component", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("defaults to no clock and stores a chosen control after creating a session", async () => {
    const user = userEvent.setup();
    const sessionId = "11111111-2222-3333-4444-555555555555";
    const post = vi.spyOn(api, "POST").mockResolvedValue({
      data: { session_id: sessionId }, error: undefined, response: new Response(),
    });
    const save = vi.spyOn(clock, "saveClock");
    renderSparringSetup();
    expect(screen.getByLabelText("Clock")).toHaveValue("none");
    await user.selectOptions(screen.getByLabelText("Clock"), "5+3");
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Start Sparring/i }));

    const control = { initialMs: 300_000, incrementMs: 3_000 };
    await waitFor(() => {
      expect(save).toHaveBeenCalledExactlyOnceWith(sessionId, {
        control, state: clock.createClock(control),
      });
    });
    expect(post).toHaveBeenCalledWith("/api/sparring/sessions", {
      body: {
        mode: "freeform", focus_area: null, relative_difficulty: 0,
        pre_game_prompt: null, mid_game_prompting_enabled: true, player_color: "white",
        opening: null, scouting_report_id: null, opponent_submode: null,
      },
    });
  });

  it("enables mid-game prompting by default in freeform mode", () => {
    renderSparringSetup(["/sparring"]);

    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    expect(modeSelect).toHaveValue("freeform");

    const promptCheckbox = screen.getByLabelText(/Enable Mid-Game Prompting/i);
    expect(promptCheckbox).toBeChecked();
  });

  it("unchecks mid-game prompting checkbox when switching to Opening Drill mode", async () => {
    const user = userEvent.setup();
    renderSparringSetup(["/sparring"]);

    const promptCheckbox = screen.getByLabelText(/Enable Mid-Game Prompting/i);
    expect(promptCheckbox).toBeChecked();

    const modeSelect = screen.getByLabelText(/Sparring Mode/i);
    await user.selectOptions(modeSelect, "opening_drill");

    expect(modeSelect).toHaveValue("opening_drill");
    expect(promptCheckbox).not.toBeChecked();
  });

  it("renders difficulty slider with correct domain labels: -100, Match (0), +50, +150", () => {
    renderSparringSetup(["/sparring"]);

    const slider = screen.getByRole("slider");
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveAttribute("min", "0");
    expect(slider).toHaveAttribute("max", "3");

    // Assert labels present in slider-labels section
    expect(screen.getByText("-100")).toBeInTheDocument();
    expect(screen.getAllByText(/Match \(0\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("+50")).toBeInTheDocument();
    expect(screen.getByText("+150")).toBeInTheDocument();
  });
});
