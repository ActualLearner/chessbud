import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { MiniBoard } from "./MiniBoard";
import { Play, Swords } from "./UI/Icons";
import { formatTimeAgo } from "../utils/time";

function formatMode(mode: string): string {
  return mode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function sideToMove(fen: string | null | undefined): "white" | "black" {
  return fen?.split(" ")[1] === "b" ? "black" : "white";
}

/** Dashboard strip listing unfinished sparring games with a resume link. */
export function ContinueGames({ limit = 3 }: { limit?: number }) {
  const { data: sessions = [] } = useQuery({
    queryKey: ["sparring-sessions", "active"],
    queryFn: async () => {
      const res = await api.GET("/api/sparring/sessions", {
        params: { query: { status: "active" } },
      });
      return Array.isArray(res.data) ? res.data : [];
    },
  });

  if (sessions.length === 0) return null;
  const shown = sessions.slice(0, limit);

  return (
    <section aria-label="Continue playing" className="bg-[#0f1117] border border-white/[0.06] rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Swords className="w-4 h-4 text-amber-400" />
          Continue playing
        </h2>
        {sessions.length > limit && (
          <span className="text-[11px] text-slate-500">
            {sessions.length - limit} more unfinished
          </span>
        )}
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {shown.map((s) => {
          const toMove = sideToMove(s.current_fen);
          const yourTurn = toMove === s.player_color;
          return (
            <li key={s.id}>
              <Link
                to={`/sparring/${s.id}`}
                className="flex items-center gap-3 p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.05] hover:border-amber-500/30 transition group"
              >
                <MiniBoard
                  fen={s.current_fen}
                  orientation={s.player_color === "black" ? "black" : "white"}
                  className="w-16 h-16"
                  label={`Position after ${String(s.move_count)} plies`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-200 truncate">
                    {s.opening_name ?? formatMode(s.mode)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {Math.ceil(s.move_count / 2)} moves · as {s.player_color} · {formatTimeAgo(s.created_at)}
                  </p>
                  <p className={`text-[11px] font-medium ${yourTurn ? "text-emerald-400" : "text-slate-400"}`}>
                    {yourTurn ? "Your move" : "Engine to move"}
                  </p>
                </div>
                <Play className="w-4 h-4 text-slate-500 group-hover:text-amber-400 shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
