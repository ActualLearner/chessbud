from __future__ import annotations

import urllib.parse
import uuid
from collections.abc import Sequence

from backend.data_sources.models import Game
from backend.insights.analytics import compute_time_control_and_habits
from backend.insights.engine import compute_detailed_insights
from backend.study.models import StudyTask


def build_personalized_study_tasks(
    player_id: uuid.UUID,
    games: Sequence[Game],
) -> tuple[list[StudyTask], str]:
    """Synthesize a 7-day structured study plan from real player metrics."""
    detailed = compute_detailed_insights(games)
    _, habits = compute_time_control_and_habits(games)
    tasks: list[StudyTask] = []

    top_weakness = detailed.weaknesses[0] if detailed.weaknesses else None
    second_weakness = detailed.weaknesses[1] if len(detailed.weaknesses) > 1 else None
    top_opening = detailed.opening_breakdown[0] if detailed.opening_breakdown else None

    # Day 1: Targeted Weakness Sparring
    focus_1 = top_weakness.focus_area if top_weakness else "Center Control & Piece Activity"
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=1,
            task_type="sparring",
            title=f"Weakness Sparring: {focus_1}",
            description=(
                top_weakness.description
                if top_weakness
                else "Play a calibrated sparring session focusing on active piece development."
            ),
            focus_area=focus_1,
            target_route=f"/sparring?mode=weakness_targeting&focus={urllib.parse.quote(focus_1)}",
            xp_reward=75,
        )
    )

    # Day 2: Tactical Pattern Training
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=2,
            task_type="puzzle",
            title="Extract & Solve Game Blunder Tactics",
            description=(
                "Scan your recent games for tactical swings and solve forcing continuations."
            ),
            focus_area="Tactical Calculation",
            target_route="/puzzles",
            xp_reward=60,
        )
    )

    # Day 3: Opening Tree Consolidation
    op_label = top_opening.opening if top_opening else "Mainline e4/d4 Principles"
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=3,
            task_type="opening",
            title=f"Repertoire Check: {op_label}",
            description=(
                "Review early theory moves and your win-rate branches in the Opening Explorer."
            ),
            focus_area=op_label,
            target_route="/openings",
            xp_reward=55,
        )
    )

    # Day 4: King Safety & Habits
    if habits.never_castled_loss_rate and habits.never_castled_loss_rate >= 40.0:
        title_4 = "Early King Safety & Castling Habit"
        desc_4 = (
            f"Your uncastled loss rate is {habits.never_castled_loss_rate}%. "
            "Castle before move 10 in a deliberate sparring match."
        )
        focus_4 = "Early Castling & King Safety"
    elif detailed.tactical_motifs.get("time_trouble_games", 0) > 0:
        title_4 = "Clock Discipline & Candidate Move Pruning"
        desc_4 = "Reduce sub-30s time scrambles by pre-planning candidate moves early."
        focus_4 = "Clock Management"
    else:
        title_4 = "Deliberate +50 Elo Practice Match"
        desc_4 = "Test your decision making slightly above your current rating target."
        focus_4 = "Deliberate Practice Zone"

    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=4,
            task_type="sparring",
            title=title_4,
            description=desc_4,
            focus_area=focus_4,
            target_route=f"/sparring?mode=freeform&focus={urllib.parse.quote(focus_4)}",
            xp_reward=70,
        )
    )

    # Day 5: Endgame Technique
    weakest_endgame = (
        min(detailed.endgame_subtypes, key=lambda x: x.win_rate)
        if detailed.endgame_subtypes
        else None
    )
    endgame_title = (
        f"Endgame Drill: {weakest_endgame.subtype.title()} Endings"
        if weakest_endgame
        else "Rook Endgame: Lucena & Philidor Mastery"
    )
    lucena_fen = "1K1k4/1P6/8/8/8/8/4R3/2r5 w - - 0 1"
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=5,
            task_type="endgame",
            title=endgame_title,
            description=(
                "Practice converting winning advantages with king activity and bridge technique."
            ),
            focus_area="Endgame Conversion",
            target_route=f"/sparring?mode=freeform&fen={urllib.parse.quote(lucena_fen)}",
            xp_reward=80,
        )
    )

    # Day 6: Sandbox Calculation & Deep Review
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=6,
            task_type="analysis",
            title="Self-Analyze Critical Middlegame Swings",
            description=(
                "Replay a recent game or explore candidate variations on the Analysis Board."
            ),
            focus_area="Self-Analysis",
            target_route="/analysis",
            xp_reward=50,
        )
    )

    # Day 7: Weekly Integration Match
    focus_7 = (
        second_weakness.focus_area
        if second_weakness
        else (
            detailed.strengths[0].focus_area if detailed.strengths else "Complete Game Integration"
        )
    )
    mode_7 = "weakness_targeting" if second_weakness else "strength_testing"
    tasks.append(
        StudyTask(
            player_id=player_id,
            day_index=7,
            task_type="sparring",
            title=f"Integration Assessment: {focus_7}",
            description=(
                "Full match combining opening prep, tactical vision, and endgame technique."
            ),
            focus_area=focus_7,
            target_route=f"/sparring?mode={mode_7}&focus={urllib.parse.quote(focus_7)}",
            xp_reward=100,
        )
    )

    summary = (
        f"Synthesized across {len(games)} game(s). Primary priority: {focus_1}. "
        f"Color split: White {habits.white_win_rate}% / Black {habits.black_win_rate}%."
    )
    return tasks, summary
