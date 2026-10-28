import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, cast

from backend.auth.deps import get_current_player
from backend.core.database import get_session
from backend.data_sources.models import Game
from backend.players.models import Player
from backend.scouting.models import (
    CreateScoutingReportRequest,
    CreateScoutingReportResponse,
    ScoutingReport,
    ScoutingReportDetail,
    ScoutingReportResponse,
    ScoutingReportSummary,
)
from backend.scouting.service import (
    compute_confidence,
    compute_head_to_head,
    compute_repertoire,
    compute_scouted_weaknesses,
    estimate_scouted_elo,
    generate_matchup_summary,
    scouting_service,
)
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, col, select

router = APIRouter(prefix="/api/scouting", tags=["scouting"])


@router.get("", response_model=list[ScoutingReportSummary])
def list_scouting_reports(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> list[ScoutingReportSummary]:
    reports = session.exec(
        select(ScoutingReport)
        .where(ScoutingReport.player_id == current_player.id)
        .order_by(col(ScoutingReport.generated_at).desc())
        .limit(20)
    ).all()
    return [
        ScoutingReportSummary(
            report_id=r.id,
            scouted_username=r.scouted_username,
            scouted_platform=r.scouted_platform,
            confidence_score=r.confidence_score,
            generated_at=r.generated_at,
            expires_at=r.expires_at,
        )
        for r in reports
    ]


@router.post("", response_model=CreateScoutingReportResponse)
async def create_scouting_report(
    request: CreateScoutingReportRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> CreateScoutingReportResponse:
    clean_username = request.username.strip()
    cached_report = scouting_service.get_cached_report(
        session=session,
        username=clean_username,
        platform=request.platform,
    )
    if cached_report:
        return CreateScoutingReportResponse(report_id=cached_report.id)

    scouted_games = await scouting_service.fetch_scouted_games(
        username=clean_username,
        platform=request.platform,
    )

    confidence = compute_confidence(len(scouted_games))
    repertoire = compute_repertoire(scouted_games)
    weaknesses = compute_scouted_weaknesses(scouted_games)
    scouted_elo = estimate_scouted_elo(scouted_games)

    player_games = list(session.exec(select(Game).where(Game.player_id == current_player.id)).all())
    head_to_head = compute_head_to_head(scouted_games, player_games)

    matchup_summary = await generate_matchup_summary(
        scouted_username=clean_username,
        repertoire=repertoire,
        weaknesses=weaknesses,
        head_to_head=head_to_head,
    )

    detail = ScoutingReportDetail(
        scouted_username=clean_username,
        scouted_platform=str(request.platform),
        total_games=len(scouted_games),
        confidence_score=str(confidence.value),
        scouted_elo=scouted_elo,
        repertoire=repertoire,
        weaknesses=weaknesses,
        head_to_head=head_to_head,
        matchup_summary=matchup_summary,
    )

    now = datetime.now(UTC)
    report = ScoutingReport(
        player_id=current_player.id,
        scouted_username=clean_username,
        scouted_platform=str(request.platform),
        report_data=json.dumps(detail.model_dump()),
        confidence_score=str(confidence.value),
        generated_at=now,
        expires_at=now + timedelta(hours=24),
    )
    session.add(report)
    session.commit()
    session.refresh(report)

    return CreateScoutingReportResponse(report_id=report.id)


@router.get("/{report_id}", response_model=ScoutingReportResponse)
def get_scouting_report(
    report_id: uuid.UUID,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> ScoutingReportResponse:
    report = session.get(ScoutingReport, report_id)
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Scouting report not found",
        )

    parsed_data = cast(dict[str, Any], json.loads(report.report_data))
    return ScoutingReportResponse(
        report_id=report.id,
        confidence_score=report.confidence_score,
        report=parsed_data,
    )
