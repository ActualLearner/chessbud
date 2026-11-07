import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { isTypingTarget, resolveHotkey, useBoardHotkeys, type BoardHotkeyHandlers } from "./useBoardHotkeys";
import { ShortcutsHelp } from "../components/ShortcutsHelp";

function Harness({ handlers, enabled = true }: { handlers: BoardHotkeyHandlers; enabled?: boolean }) {
  useBoardHotkeys(handlers, enabled);
  return <input aria-label="notes" />;
}

describe("resolveHotkey", () => {
  const base = { ctrlKey: false, metaKey: false, altKey: false, target: document.body };

  it("maps arrows, vim keys and letters", () => {
    expect(resolveHotkey({ ...base, key: "ArrowLeft" })).toBe("onPrevious");
    expect(resolveHotkey({ ...base, key: "j" })).toBe("onNext");
    expect(resolveHotkey({ ...base, key: "F" })).toBe("onFlip");
    expect(resolveHotkey({ ...base, key: "End" })).toBe("onLast");
    expect(resolveHotkey({ ...base, key: "?" })).toBe("onHelp");
  });

  it("ignores modified keys and unknown keys", () => {
    expect(resolveHotkey({ ...base, key: "f", ctrlKey: true })).toBeNull();
    expect(resolveHotkey({ ...base, key: "z" })).toBeNull();
  });

  it("ignores keys typed into form fields", () => {
    const input = document.createElement("input");
    expect(isTypingTarget(input)).toBe(true);
    expect(resolveHotkey({ ...base, key: "f", target: input })).toBeNull();
  });
});

describe("useBoardHotkeys", () => {
  it("calls the matching handler", () => {
    const onNext = vi.fn();
    const onFlip = vi.fn();
    render(<Harness handlers={{ onNext, onFlip }} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "f" });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onFlip).toHaveBeenCalledTimes(1);
  });

  it("does nothing while typing or when disabled", () => {
    const onFlip = vi.fn();
    const { rerender } = render(<Harness handlers={{ onFlip }} />);
    fireEvent.keyDown(screen.getByLabelText("notes"), { key: "f" });
    expect(onFlip).not.toHaveBeenCalled();

    rerender(<Harness handlers={{ onFlip }} enabled={false} />);
    fireEvent.keyDown(window, { key: "f" });
    expect(onFlip).not.toHaveBeenCalled();
  });
});

describe("ShortcutsHelp", () => {
  it("lists only the shortcuts a page supports", () => {
    render(<ShortcutsHelp isOpen onClose={vi.fn()} available={["onNext", "onFlip"]} />);
    const list = screen.getByRole("list", { name: "Keyboard shortcuts" });
    expect(list.querySelectorAll("li")).toHaveLength(2);
    expect(screen.getByText("Flip board")).toBeInTheDocument();
    expect(screen.queryByText("Request a hint")).not.toBeInTheDocument();
  });
});
