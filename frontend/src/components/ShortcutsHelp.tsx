import { Modal } from "./UI/Modal";
import { Keyboard } from "./UI/Icons";
import { BOARD_HOTKEYS, type BoardHotkeyHandlers } from "../hooks/useBoardHotkeys";

interface ShortcutsHelpProps {
  isOpen: boolean;
  onClose: () => void;
  /** Only list shortcuts that the current page actually handles. */
  available?: (keyof BoardHotkeyHandlers)[];
}

export function ShortcutsHelp({ isOpen, onClose, available }: ShortcutsHelpProps) {
  const rows = available
    ? BOARD_HOTKEYS.filter((h) => available.includes(h.action))
    : BOARD_HOTKEYS;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-amber-400" />
          Keyboard shortcuts
        </span>
      }
    >
      <ul className="divide-y divide-white/[0.05]" aria-label="Keyboard shortcuts">
        {rows.map((row) => (
          <li key={row.action} className="flex items-center justify-between py-2.5 text-sm">
            <span className="text-slate-300">{row.label}</span>
            <span className="flex gap-1">
              {row.keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-[1.75rem] text-center px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.1] text-[11px] font-mono text-slate-200"
                >
                  {k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
