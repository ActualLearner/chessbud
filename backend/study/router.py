from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import Game
from backend.players.models import Player
from backend.study.models import (
    PlayerStudyProgress,
    StudyPlanResponse,
    StudyTask,
    StudyTaskPublic,
    ToggleStudyTaskResponse,
)
from backend.study.service import build_personalized_study_tasks
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, col, select

router = APIRouter(prefix="/api/study", tags=["study"])


def _get_or_create_progress(session: Session, player_id: uuid.UUID) -> PlayerStudyProgress:
    prog = session.exec(
        select(PlayerStudyProgress).where(PlayerStudyProgress.player_id == player_id)
    ).first()
    if not prog:
        prog = PlayerStudyProgress(player_id=player_id)
        session.add(prog)
        session.commit()
        session.refresh(prog)
    return prog


def _level_info(total_xp: int) -> tuple[int, int]:
    level = (total_xp // 250) + 1
    xp_to_next = 250 - (total_xp % 250)
    return level, xp_to_next


def _to_public(task: StudyTask) -> StudyTaskPublic:
    return StudyTaskPublic(
        id=task.id,
        day_index=task.day_index,
        task_type=task.task_type,
        title=task.title,
        description=task.description,
        focus_area=task.focus_area,
        target_route=task.target_route,
        xp_reward=task.xp_reward,
        completed=task.completed,
        completed_at=task.completed_at,
    )


@router.get("/plan", response_model=StudyPlanResponse)
def get_study_plan(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> StudyPlanResponse:
    prog = _get_or_create_progress(session, current_player.id)
    tasks = list(
        session.exec(
            select(StudyTask)
            .where(StudyTask.player_id == current_player.id)
            .order_by(col(StudyTask.day_index))
        ).all()
    )
    games = session.exec(select(Game).where(Game.player_id == current_player.id)).all()

    if not tasks:
        generated, summary = build_personalized_study_tasks(current_player.id, games)
        for t in generated:
            session.add(t)
        session.commit()
        for t in generated:
            session.refresh(t)
        tasks = generated
    else:
        _, summary = build_personalized_study_tasks(current_player.id, games)

    done_count = sum(1 for t in tasks if t.completed)
    completion_pct = round((done_count / len(tasks)) * 100.0, 1) if tasks else 0.0
    level, xp_to_next = _level_info(prog.total_xp)

    return StudyPlanResponse(
        total_xp=prog.total_xp,
        level=level,
        xp_to_next_level=xp_to_next,
        streak_days=prog.streak_days,
        completed_tasks_count=prog.completed_tasks_count,
        completion_pct=completion_pct,
        diagnostic_summary=summary,
        tasks=[_to_public(t) for t in tasks],
    )


@router.post("/refresh", response_model=StudyPlanResponse)
def refresh_study_plan(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> StudyPlanResponse:
    existing = list(
        session.exec(select(StudyTask).where(StudyTask.player_id == current_player.id)).all()
    )
    for t in existing:
        session.delete(t)
    session.commit()
    return get_study_plan(current_player=current_player, session=session)


@router.post("/tasks/{task_id}/toggle", response_model=ToggleStudyTaskResponse)
def toggle_study_task(
    task_id: uuid.UUID,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> ToggleStudyTaskResponse:
    task = session.get(StudyTask, task_id)
    if not task or task.player_id != current_player.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Study task not found",
        )

    prog = _get_or_create_progress(session, current_player.id)
    now = datetime.now(UTC)
    today = now.date()

    if not task.completed:
        task.completed = True
        task.completed_at = now
        prog.total_xp += task.xp_reward
        prog.completed_tasks_count += 1
        if prog.last_activity_day is None:
            prog.streak_days = 1
        elif prog.last_activity_day == today - timedelta(days=1):
            prog.streak_days += 1
        elif prog.last_activity_day != today:
            prog.streak_days = 1
        prog.last_activity_day = today
    else:
        task.completed = False
        task.completed_at = None
        prog.total_xp = max(0, prog.total_xp - task.xp_reward)
        prog.completed_tasks_count = max(0, prog.completed_tasks_count - 1)

    session.add(task)
    session.add(prog)
    session.commit()
    session.refresh(task)
    session.refresh(prog)

    all_tasks = list(
        session.exec(select(StudyTask).where(StudyTask.player_id == current_player.id)).all()
    )
    done_count = sum(1 for t in all_tasks if t.completed)
    pct = round((done_count / len(all_tasks)) * 100.0, 1) if all_tasks else 0.0
    level, _ = _level_info(prog.total_xp)

    return ToggleStudyTaskResponse(
        task=_to_public(task),
        total_xp=prog.total_xp,
        level=level,
        streak_days=prog.streak_days,
        completion_pct=pct,
    )
