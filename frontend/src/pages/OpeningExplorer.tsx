import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Chess, DEFAULT_FEN } from "../chess";
import { api } from "../api/client";
import type { components } from "../api/schema";
import { Chessboard, type MovePayload } from "../components/Chessboard/Chessboard";
import { MoveHistory } from "../components/MoveHistory";
import {
  BookOpen,
  Check,
  Copy,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
  Zap,
} from "../components/UI/Icons";
import {
  OPENING_STUDY_CATALOG,
  type StudyCategory,
  type StudyEntry,
} from "../data/openingCatalog";
import { useBoardPreferences } from "../hooks/useBoardPreferences";
import { useBoardHotkeys } from "../hooks/useBoardHotkeys";
import { ShortcutsHelp } from "../components/ShortcutsHelp";

interface TimelineFrame {
  fen: string;
  lastMove: { from: string; to: string } | null;
}

const CATEGORIES: ("All" | StudyCategory)[] = [
  "All",
  "Open Games",
  "Semi-Open",
  "Closed Games",
  "Indian Systems",
  "Flank & System",
  "Endgame Reference",
];

export function OpeningExplorer() {
  const { boardProps, lastMoveHighlight } = useBoardPreferences();
  const navigate = useNavigate();
  const [category, setCategory] = useState<"All" | StudyCategory>("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(OPENING_STUDY_CATALOG[0]?.id ?? "");
  const [viewPly, setViewPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [copiedFen, setCopiedFen] = useState(false);
  const [rightTab, setRightTab] = useState<"tree" | "plans" | "traps">("plans");
  const [treeColor, setTreeColor] = useState<"all" | "white" | "black">("all");
  const [customLine, setCustomLine] = useState<{ rootFen: string; moves: string[] } | null>(null);

  const filtered = useMemo(
    () =>
      OPENING_STUDY_CATALOG.filter(
        (entry) =>
          (category === "All" || entry.category === category) &&
          (entry.name.toLowerCase().includes(search.toLowerCase()) ||
            entry.eco.toLowerCase().includes(search.toLowerCase()) ||
            entry.summary.toLowerCase().includes(search.toLowerCase()))
      ),
    [category, search]
  );

  const fallbackEntry: StudyEntry = {
    id: "fallback",
    eco: "C50",
    name: "Standard Chess",
    category: "Open Games",
    fen: DEFAULT_FEN,
    moves: ["e4", "e5"],
    recommendedColor: "white",
    pawnBreaks: [],
    whitePlans: [],
    blackPlans: [],
    keyTraps: [],
    summary: "Standard starting position.",
  };

  const selectedEntry: StudyEntry =
    OPENING_STUDY_CATALOG.find((e) => e.id === selectedId) ??
    filtered[0] ??
    OPENING_STUDY_CATALOG[0] ??
    fallbackEntry;

  const activeRootFen = customLine ? customLine.rootFen : selectedEntry.fen;
  const activeMoves = customLine ? customLine.moves : selectedEntry.moves;

  useEffect(() => {
    setCustomLine(null);
    setOrientation(selectedEntry.recommendedColor);
    setViewPly(selectedEntry.moves.length);
  }, [selectedEntry.id, selectedEntry.recommendedColor, selectedEntry.moves.length]);

  const timeline = useMemo<TimelineFrame[]>(() => {
    const g = new Chess(activeRootFen);
    const frames: TimelineFrame[] = [{ fen: g.fen(), lastMove: null }];
    for (const san of activeMoves) {
      try {
        const mv = g.move(san);
        frames.push({ fen: g.fen(), lastMove: { from: mv.from, to: mv.to } });
      } catch {
        break;
      }
    }
    return frames;
  }, [activeRootFen, activeMoves]);

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useBoardHotkeys({
    onPrevious: () => {
      setViewPly((p) => Math.max(0, p - 1));
    },
    onNext: () => {
      setViewPly((p) => Math.min(timeline.length - 1, p + 1));
    },
    onFirst: () => {
      setViewPly(0);
    },
    onLast: () => {
      setViewPly(timeline.length - 1);
    },
    onFlip: () => {
      setOrientation((o) => (o === "white" ? "black" : "white"));
    },
    onHelp: () => {
      setShortcutsOpen((open) => !open);
    },
  });

  const activeFrame = timeline[viewPly] ?? timeline[0] ?? { fen: DEFAULT_FEN, lastMove: null };

  const { data: treeData } = useQuery({
    queryKey: ["opening-tree", activeFrame.fen, treeColor],
    queryFn: async () => {
      const res = await api.GET("/api/openings/tree", {
        params: { query: { fen: activeFrame.fen, color: treeColor } },
      });
      return res.data ?? null;
    },
    enabled: rightTab === "tree",
  });

  const { data: trapsList = [] } = useQuery({
    queryKey: ["opening-traps"],
    queryFn: async () => {
      const res = await api.GET("/api/openings/traps");
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: rightTab === "traps",
  });

  const handleExplorerMoveSan = (san: string) => {
    const g = new Chess(activeFrame.fen);
    try {
      const mv = g.move(san);
      const next = [...activeMoves.slice(0, viewPly), mv.san];
      setCustomLine({ rootFen: activeRootFen, moves: next });
      setViewPly(next.length);
    } catch {
      // ignore invalid SAN move
    }
  };

  const handleBoardDrop = (mvPayload: MovePayload) => {
    const g = new Chess(activeFrame.fen);
    try {
      const input: { from: string; to: string; promotion?: string } = {
        from: mvPayload.from,
        to: mvPayload.to,
      };
      if (mvPayload.promotion) input.promotion = mvPayload.promotion;
      const mv = g.move(input);
      const next = [...activeMoves.slice(0, viewPly), mv.san];
      setCustomLine({ rootFen: activeRootFen, moves: next });
      setViewPly(next.length);
      setRightTab("tree");
    } catch {
      // ignore illegal board moves
    }
  };

  const handleLoadTrap = (trap: components["schemas"]["OpeningTrapItem"]) => {
    setCustomLine({ rootFen: DEFAULT_FEN, moves: trap.moves });
    setViewPly(trap.moves.length);
    setOrientation(trap.side.toLowerCase() === "black" ? "black" : "white");
  };

  const handleCopyFen = () => {
    void navigator.clipboard.writeText(activeFrame.fen);
    setCopiedFen(true);
    setTimeout(() => {
      setCopiedFen(false);
    }, 1500);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 opening-explorer-page">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Interactive Repertoire & Endgame Encyclopedia</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">
            Opening & Endgame Explorer
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Study mainline plans, pawn breaks, tactical watchouts, and launch live sparring from any move.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigate(
                `/sparring?mode=freeform&fen=${encodeURIComponent(activeFrame.fen)}`
              );
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow-md shadow-amber-500/15"
          >
            <Swords className="w-3.5 h-3.5" />
            Spar From Current Board
          </button>

          <button
            type="button"
            onClick={() => {
              void navigate("/sparring?mode=opening_drill");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-semibold text-xs transition"
          >
            Drill Full Opening Tree
          </button>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                category === cat
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                  : "bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
            placeholder="Filter by ECO, name, or theme..."
            aria-label="Search openings"
            className="w-full rounded-xl border border-slate-800 bg-slate-900/90 pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Catalog Selector List */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-800 bg-[#0f1117] p-3 space-y-1.5 max-h-[600px] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 text-center">No matching studies.</p>
          ) : (
            filtered.map((item) => {
              const active = item.id === selectedEntry.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition space-y-1 ${
                    active
                      ? "border-amber-500/40 bg-amber-500/10 text-slate-100"
                      : "border-transparent hover:border-slate-800 hover:bg-white/[0.02] text-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-400 font-bold">
                      {item.eco}
                    </span>
                    <span className="text-slate-500">{item.category}</span>
                  </div>
                  <div className="text-xs font-semibold leading-snug">{item.name}</div>
                </button>
              );
            })
          )}
        </aside>

        {/* Center Board */}
        <div className="lg:col-span-5 flex flex-col items-center space-y-3">
          <div className="w-full max-w-[480px] flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="font-mono">
              {selectedEntry.eco}: {selectedEntry.name}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyFen}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-800 bg-slate-900 text-[11px] hover:text-amber-300 transition"
                title="Copy current FEN"
              >
                {copiedFen ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                FEN
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrientation((o) => (o === "white" ? "black" : "white"));
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-800 bg-slate-900 text-[11px] hover:text-amber-300 transition"
              >
                <RotateCcw className="w-3 h-3" />
                Flip
              </button>
            </div>
          </div>

          <div className="w-full max-w-[480px] rounded-2xl p-3 bg-[#0c0a08] border border-amber-900/25 shadow-xl">
            <Chessboard
              fen={activeFrame.fen}
              orientation={orientation}
              {...boardProps}
              lastMove={lastMoveHighlight(activeFrame.lastMove)}
              onMove={handleBoardDrop}
            />
          </div>

          <div className="w-full max-w-[480px] h-[220px]">
            <MoveHistory
              moves={activeMoves}
              currentPly={viewPly}
              onSelectPly={(ply) => {
                setViewPly(ply);
              }}
              onFlipBoard={() => {
                setOrientation((o) => (o === "white" ? "black" : "white"));
              }}
              pgnText={activeMoves.join(" ")}
            />
          </div>
        </div>

        {/* Strategic Notes / Live Tree / Classic Traps Panel */}
        <section className="lg:col-span-4 space-y-4">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0f1117] p-1.5">
            {(
              [
                ["plans", "Plans"],
                ["tree", "Move Tree & Stats"],
                ["traps", "Classic Traps"],
              ] as const
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setRightTab(tabKey);
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
                  rightTab === tabKey
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>

          {rightTab === "tree" ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-100">
                    {treeData?.opening_name ?? "Position Continuations"}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {String(treeData?.total_matching_games ?? 0)} matching games
                  </div>
                </div>
                <select
                  aria-label="Filter tree by player color"
                  value={treeColor}
                  onChange={(e) => {
                    setTreeColor(e.target.value as "all" | "white" | "black");
                  }}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value="all">Both Colors</option>
                  <option value="white">As White</option>
                  <option value="black">As Black</option>
                </select>
              </div>

              <div className="space-y-1.5 max-h-[380px] overflow-y-auto">
                {(treeData?.moves ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No recorded games or book entries at this exact position yet. Try stepping back or making a move!
                  </p>
                ) : (
                  (treeData?.moves ?? []).map((entry) => (
                    <button
                      key={entry.uci}
                      type="button"
                      onClick={() => {
                        handleExplorerMoveSan(entry.san);
                      }}
                      className="w-full text-left p-2.5 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-amber-500/40 transition space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-amber-300">
                          {entry.san}
                          {entry.is_theory && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-sans">
                              Theory
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {entry.games > 0
                            ? `${String(entry.games)}g • ${String(entry.win_rate)}%`
                            : "Book"}
                        </span>
                      </div>
                      {entry.theory_note && (
                        <div className="text-[11px] text-slate-400 truncate">
                          {entry.theory_note}
                        </div>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : rightTab === "traps" ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-2.5 max-h-[460px] overflow-y-auto">
              {trapsList.map((trap) => (
                <button
                  key={trap.id}
                  type="button"
                  onClick={() => {
                    handleLoadTrap(trap);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-800 bg-slate-900/70 hover:border-rose-500/40 transition space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-amber-400 font-bold">
                      {trap.eco} • {trap.side}
                    </span>
                    <span className="text-rose-300">{trap.punishment}</span>
                  </div>
                  <div className="text-xs font-bold text-slate-100">{trap.name}</div>
                  <p className="text-[11px] text-slate-400">{trap.explanation}</p>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Strategic Blueprint</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{selectedEntry.summary}</p>
                {selectedEntry.pawnBreaks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-slate-400 mr-1">Key Pawn Breaks:</span>
                    {selectedEntry.pawnBreaks.map((brk) => (
                      <span
                        key={brk}
                        className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] font-bold"
                      >
                        {brk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  White&rsquo;s Core Plans
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {selectedEntry.whitePlans.map((plan) => (
                    <li key={plan} className="flex items-start gap-2">
                      <span className="text-emerald-400 mt-0.5">•</span>
                      <span>{plan}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-sky-400" />
                  Black&rsquo;s Core Counterplay
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {selectedEntry.blackPlans.map((plan) => (
                    <li key={plan} className="flex items-start gap-2">
                      <span className="text-sky-400 mt-0.5">•</span>
                      <span>{plan}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {selectedEntry.keyTraps.length > 0 && (
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Tactical Watchouts &amp; Traps
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {selectedEntry.keyTraps.map((trap) => (
                      <li key={trap} className="flex items-start gap-2">
                        <span className="text-rose-400 mt-0.5">•</span>
                        <span>{trap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>
      <ShortcutsHelp
        isOpen={shortcutsOpen}
        onClose={() => {
          setShortcutsOpen(false);
        }}
        available={["onPrevious", "onNext", "onFirst", "onLast", "onFlip", "onHelp"]}
      />
    </div>
  );
}
