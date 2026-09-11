import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect } from "vitest";
import { SparringSetup } from "./pages/SparringSetup";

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
