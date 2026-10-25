import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { components } from "../api/schema";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from "../components/UI/Icons";

type StudyTaskPublic = components["schemas"]["StudyTaskPublic"];

const TASK_TYPE_STYLES: Record<string, string> = {
  sparring: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  puzzle: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  opening: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  endgame: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  analysis: "bg-slate-700/40 text-slate-200 border-slate-600/40",
};

export function StudyPlan() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | "pending" | "completed">("all");
  const [rebuilding, setRebuilding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const {
    data: plan,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["study-plan"],
    queryFn: async () => {
      const res = await api.GET("/api/study/plan");
      return res.data ?? null;
    },
  });

  const handleRefreshPlan = async () => {
    setRebuilding(true);
    try {
      await api.POST("/api/study/refresh");
      await refetch();
    } finally {
      setRebuilding(false);
    }
  };

  const handleToggleTask = async (taskId: string) => {
    setTogglingId(taskId);
    try {
      await api.POST("/api/study/tasks/{task_id}/toggle", {
        params: { path: { task_id: taskId } },
      });
      await refetch();
    } finally {
      setTogglingId(null);
    }
  };

  const visibleTasks: StudyTaskPublic[] = (plan?.tasks ?? []).filter((t) => {
    if (filter === "pending") return !t.completed;
    if (filter === "completed") return t.completed;
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 study-plan-page">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Personalized 7-Day Improvement Curriculum</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">Study Plan</h1>
          <p className="text-xs text-slate-400 mt-1">
            Structured daily exercises tailored from your weakest phases, openings, and game habits.
          </p>
        </div>

        <button
          type="button"
          disabled={rebuilding}
          onClick={() => {
            void handleRefreshPlan();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-bold transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${rebuilding ? "animate-spin" : ""}`} />
          <span>{rebuilding ? "Rebuilding Plan..." : "Rebuild From Latest Games"}</span>
        </button>
      </header>

      {isLoading ? (
        <div className="py-16 flex items-center justify-center gap-3 text-slate-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          <span>Synthesizing your personalized training curriculum...</span>
        </div>
      ) : plan ? (
        <>
          {/* Progress Stats Cards */}
          <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Mastery Level
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-100">
                Level {String(plan.level)}
              </div>
              <div className="text-[11px] text-amber-400 font-mono">
                {String(plan.total_xp)} XP ({String(plan.xp_to_next_level)} to next)
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-emerald-400" />
                Weekly Completion
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-400">
                {String(plan.completion_pct)}%
              </div>
              <svg viewBox="0 0 100 4" className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <rect
                  x="0"
                  y="0"
                  width={Math.min(100, Math.max(0, plan.completion_pct))}
                  height="4"
                  fill="#10b981"
                />
              </svg>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Study Streak
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-100">
                {String(plan.streak_days)} day(s)
              </div>
              <div className="text-[11px] text-slate-400">
                {String(plan.completed_tasks_count)} total completed
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-4 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-amber-400" />
                Coach Diagnostic
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{plan.diagnostic_summary}</p>
            </div>
          </section>

          {/* Filter Pills */}
          <div className="flex items-center gap-2">
            {(
              [
                ["all", "All Days"],
                ["pending", "Remaining"],
                ["completed", "Completed"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setFilter(k);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  filter === k
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/40"
                    : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* 7-Day Task Cards */}
          <div className="space-y-3">
            {visibleTasks.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-[#0f1117] p-8 text-center text-xs text-slate-400">
                No tasks in this view.
              </div>
            ) : (
              visibleTasks.map((task) => (
                <article
                  key={task.id}
                  className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                    task.completed
                      ? "border-emerald-900/40 bg-emerald-950/10"
                      : "border-slate-800 bg-[#0f1117]"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <button
                      type="button"
                      disabled={togglingId === task.id}
                      onClick={() => {
                        void handleToggleTask(task.id);
                      }}
                      aria-label={`Mark Day ${String(task.day_index)} complete`}
                      className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition ${
                        task.completed
                          ? "bg-emerald-500 border-emerald-400 text-slate-950"
                          : "border-slate-700 bg-slate-900 hover:border-amber-400"
                      }`}
                    >
                      {task.completed && <CheckCircle2 className="w-4 h-4" />}
                    </button>

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-bold">
                          DAY {String(task.day_index)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border uppercase font-bold ${
                            TASK_TYPE_STYLES[task.task_type] ??
                            "bg-slate-800 text-slate-300 border-slate-700"
                          }`}
                        >
                          {task.task_type}
                        </span>
                        <span className="text-emerald-400 font-semibold">
                          +{String(task.xp_reward)} XP
                        </span>
                      </div>

                      <h2
                        className={`text-sm font-bold ${
                          task.completed ? "line-through text-slate-400" : "text-slate-100"
                        }`}
                      >
                        {task.title}
                      </h2>
                      <p className="text-xs text-slate-400 leading-relaxed">{task.description}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void navigate(task.target_route);
                    }}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
                  >
                    <span>Start Exercise</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </article>
              ))
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
