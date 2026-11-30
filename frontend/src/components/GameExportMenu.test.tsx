import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GameExportMenu } from "./GameExportMenu";
import { DEFAULT_FEN } from "../chess";

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderMenu() {
  return render(
    <MemoryRouter initialEntries={["/review"]}>
      <Routes>
        <Route
          path="/review"
          element={
            <GameExportMenu
              moves={["e4", "e5", "Nf3"]}
              currentFen="rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"
              startFen={DEFAULT_FEN}
              headers={{ White: "You", Black: "Director Engine" }}
              filenameParts={["sparring"]}
            />
          }
        />
        <Route path="/analysis" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("GameExportMenu", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies the PGN and the current FEN", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Copy PGN" }));
    expect(writeText.mock.calls[0]?.[0]).toMatch(/\[White "You"\][\s\S]*1\. e4 e5 2\. Nf3/);
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy FEN" }));
    expect(writeText).toHaveBeenLastCalledWith(
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"
    );
  });

  it("downloads a .pgn file", async () => {
    const user = userEvent.setup();
    const createUrl = vi.fn(() => "blob:test");
    const revokeUrl = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Download" }));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toMatch(/^chessbud-\d{4}-\d{2}-\d{2}-sparring\.pgn$/);
    expect(revokeUrl).toHaveBeenCalledWith("blob:test");
  });

  it("opens the game on the analysis board", async () => {
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole("button", { name: "Analyse" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/analysis?moves=e4+e5+Nf3");
  });
});
