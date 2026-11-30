import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, Check, Copy, Download } from "./UI/Icons";
import { analysisUrl, buildPgn, copyText, downloadText, pgnFilename, type PgnExportInput } from "../utils/gameExport";

interface GameExportMenuProps extends PgnExportInput {
  /** Position currently shown on the board, for "Copy FEN". */
  currentFen: string;
  /** Extra words for the download file name, e.g. ["white", "vs", "engine"]. */
  filenameParts?: string[];
  /** Hide the "Analyse" button (e.g. when already on the analysis board). */
  showAnalyse?: boolean;
}

type CopyTarget = "pgn" | "fen" | null;

export function GameExportMenu({
  currentFen,
  filenameParts = [],
  showAnalyse = true,
  ...pgnInput
}: GameExportMenuProps) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState<CopyTarget>(null);

  const flash = (target: CopyTarget) => {
    setCopied(target);
    window.setTimeout(() => {
      setCopied(null);
    }, 1500);
  };

  const btn =
    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] text-slate-300 transition";

  return (
    <div role="group" aria-label="Export game" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={btn}
        onClick={() => {
          void copyText(buildPgn(pgnInput)).then((ok) => {
            if (ok) flash("pgn");
          });
        }}
      >
        {copied === "pgn" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        {copied === "pgn" ? "Copied" : "Copy PGN"}
      </button>
      <button
        type="button"
        className={btn}
        onClick={() => {
          void copyText(currentFen).then((ok) => {
            if (ok) flash("fen");
          });
        }}
      >
        {copied === "fen" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
        {copied === "fen" ? "Copied" : "Copy FEN"}
      </button>
      <button
        type="button"
        className={btn}
        onClick={() => {
          downloadText(pgnFilename(filenameParts), buildPgn(pgnInput));
        }}
      >
        <Download className="w-3.5 h-3.5" />
        Download
      </button>
      {showAnalyse && (
        <button
          type="button"
          className={btn}
          onClick={() => {
            void navigate(analysisUrl(pgnInput.startFen, pgnInput.moves));
          }}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Analyse
        </button>
      )}
    </div>
  );
}
