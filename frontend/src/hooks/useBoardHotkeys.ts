import { useEffect, useRef } from "react";

export interface BoardHotkeyHandlers {
  /** Step one ply back (ArrowLeft / K). */
  onPrevious?: () => void;
  /** Step one ply forward (ArrowRight / J). */
  onNext?: () => void;
  /** Jump to the starting position (Home / ArrowUp). */
  onFirst?: () => void;
  /** Jump to the latest position (End / ArrowDown). */
  onLast?: () => void;
  /** Flip the board (F). */
  onFlip?: () => void;
  /** Toggle the shortcut help overlay (?). */
  onHelp?: () => void;
  /** Request a hint (H). */
  onHint?: () => void;
  /** Escape: cancel a pending action such as a premove or move confirmation. */
  onCancel?: () => void;
  /** Enter: confirm a pending move. */
  onConfirm?: () => void;
}

export const BOARD_HOTKEYS: { keys: string[]; action: keyof BoardHotkeyHandlers; label: string }[] = [
  { keys: ["←", "K"], action: "onPrevious", label: "Previous move" },
  { keys: ["→", "J"], action: "onNext", label: "Next move" },
  { keys: ["Home", "↑"], action: "onFirst", label: "Starting position" },
  { keys: ["End", "↓"], action: "onLast", label: "Latest position" },
  { keys: ["F"], action: "onFlip", label: "Flip board" },
  { keys: ["H"], action: "onHint", label: "Request a hint" },
  { keys: ["Enter"], action: "onConfirm", label: "Confirm pending move" },
  { keys: ["Esc"], action: "onCancel", label: "Cancel premove / pending move" },
  { keys: ["?"], action: "onHelp", label: "Show these shortcuts" },
];

const KEY_TO_ACTION: Record<string, keyof BoardHotkeyHandlers> = {
  ArrowLeft: "onPrevious",
  k: "onPrevious",
  ArrowRight: "onNext",
  j: "onNext",
  Home: "onFirst",
  ArrowUp: "onFirst",
  End: "onLast",
  ArrowDown: "onLast",
  f: "onFlip",
  h: "onHint",
  Escape: "onCancel",
  Enter: "onConfirm",
  "?": "onHelp",
};

/** True when the key event comes from a field the user is typing into. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** Resolve a keyboard event to a hotkey action, or null when none applies. */
export function resolveHotkey(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "target">):
  | keyof BoardHotkeyHandlers
  | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTypingTarget(event.target)) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return KEY_TO_ACTION[key] ?? KEY_TO_ACTION[event.key] ?? null;
}

/**
 * Global keyboard shortcuts for board pages. Handlers are read through a ref,
 * so callers can pass inline closures without re-binding the listener.
 */
export function useBoardHotkeys(handlers: BoardHotkeyHandlers, enabled = true): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const action = resolveHotkey(event);
      if (!action) return;
      const handler = handlersRef.current[action];
      if (!handler) return;
      event.preventDefault();
      handler();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled]);
}
