import io
import json
import uuid
from typing import Annotated, Any, Literal, cast

import chess
import chess.pgn
from backend.auth.deps import get_current_player
from backend.auth.jwt_codec import decode_jwt
from backend.core import database
from backend.core.config import settings
from backend.core.database import get_session
from backend.data_sources.models import Game, PlayerColor, estimate_player_elo
from backend.director.service import director_service
from backend.engine.service import engine_service
from backend.insights.engine import compute_insights
from backend.players.models import Player
from backend.scouting.models import ScoutingReport
from backend.sparring.bias import blend_bias
from backend.sparring.controls import evaluate_draw_offer, take_back_last_move
from backend.sparring.models import (
    CreateSparringSessionRequest,
    CreateSparringSessionResponse,
    HintEvent,
    OpeningDrillInfo,
    RematchRequest,
    SparringActionRequest,
    SparringActionResponse,
    SparringMode,
    SparringSession,
    SparringSessionSummary,
)
from backend.sparring.service import find_saved_game, save_completed_game
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlmodel import Session, select

router = APIRouter(prefix="/api/sparring", tags=["sparring"])
ws_router = APIRouter(tags=["sparring_ws"])


@router.get("/openings", response_model=list[OpeningDrillInfo])
def list_openings() -> list[OpeningDrillInfo]:
    return [
        OpeningDrillInfo(
            eco="B90",
            name="Sicilian Defense: Najdorf Variation",
            pgn="1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5",
            category="Sharp Tactical",
            description="Dynamic asymmetrical structure contesting d4 and b5.",
        ),
        OpeningDrillInfo(
            eco="B12",
            name="Caro-Kann Defense: Advance Variation",
            pgn="1. e4 c6 2. d4 d5 3. e5 Bf5",
            category="Solid Structural",
            description="Classical pawn-chain battle focusing on the c5 and f6 breaks.",
        ),
        OpeningDrillInfo(
            eco="C50",
            name="Italian Game: Giuoco Piano",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5",
            category="Classical",
            description="Rapid piece development and central c3-d4 tension.",
        ),
        OpeningDrillInfo(
            eco="C65",
            name="Ruy Lopez: Berlin Defense",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6",
            category="Solid Endgame",
            description="Classical central pressure testing precision in technical positions.",
        ),
        OpeningDrillInfo(
            eco="D30",
            name="Queen's Gambit Declined",
            pgn="1. d4 d5 2. c4 e6",
            category="Closed Positional",
            description="Classical central tension around d5, c4, and minority attacks.",
        ),
        OpeningDrillInfo(
            eco="E60",
            name="King's Indian Defense",
            pgn="1. d4 Nf6 2. c4 g6",
            category="Hypermodern",
            description="Opposite-wing pawn storms pitting White's c5 against Black's f5.",
        ),
        OpeningDrillInfo(
            eco="C00",
            name="French Defense",
            pgn="1. e4 e6",
            category="Closed Positional",
            description="Dark-square blockade and structural counterplay against d4.",
        ),
        OpeningDrillInfo(
            eco="B76",
            name="Sicilian Defense: Dragon Yugoslav Attack",
            pgn="1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 O-O",
            category="Sharp Tactical",
            description="Opposite-side castling race along the h-file and c-file.",
        ),
        OpeningDrillInfo(
            eco="D02",
            name="London System",
            pgn="1. d4 d5 2. Nf3 Nf6 3. Bf4",
            category="System",
            description="Solid e4-outpost pyramid setup with flexible middlegame plans.",
        ),
        OpeningDrillInfo(
            eco="C45",
            name="Scotch Game",
            pgn="1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4",
            category="Open Tactical",
            description="Open central diagonals and early queenside initiative.",
        ),
        OpeningDrillInfo(
            eco="E20",
            name="Nimzo-Indian Defense",
            pgn="1. d4 Nf6 2. c4 e6 3. Nc3 Bb4",
            category="Strategic",
            description="Control of e4 and structural imbalance on the c-file.",
        ),
        OpeningDrillInfo(
            eco="D10",
            name="Slav Defense",
            pgn="1. d4 d5 2. c4 c6",
            category="Solid Structural",
            description="Sound c6 support allowing active development of the light-squared bishop.",
        ),
        OpeningDrillInfo(
            eco="A20",
            name="English Opening: Reversed Sicilian",
            pgn="1. c4 e5 2. Nc3 Nf6 3. g3",
            category="Flank Positional",
            description="Fianchetto pressure down the h1-a8 diagonal with central flexibility.",
        ),
        OpeningDrillInfo(
            eco="C25",
            name="Vienna Game",
            pgn="1. e4 e5 2. Nc3 Nf6 3. f4",
            category="Sharp Tactical",
            description="Aggressive f4 kingside gambit motifs with sound piece backing.",
        ),
        OpeningDrillInfo(
            eco="B00",
            name="1. e4 Repertoire Branch (Multi-Variation)",
            pgn="1. e4",
            category="Repertoire Branch",
            is_branch=True,
            variations=[
                ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"],
                ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"],
                ["e4", "c5", "Nf3", "d6", "d4", "cxd4"],
                ["e4", "c6", "d4", "d5", "Nc3", "dxe4"],
                ["e4", "e6", "d4", "d5", "Nc3", "Bb4"],
            ],
            description=(
                "Drills branching replies against 1.e4: Open, Sicilian, Caro-Kann & French."
            ),
        ),
        OpeningDrillInfo(
            eco="B20",
            name="Sicilian Complex Branch (Open & Anti-Sicilians)",
            pgn="1. e4 c5",
            category="Repertoire Branch",
            is_branch=True,
            variations=[
                ["e4", "c5", "Nf3", "d6", "d4", "cxd4"],
                ["e4", "c5", "Nf3", "Nc6", "Bb5", "g6"],
                ["e4", "c5", "c3", "Nf6", "e5", "Nd5"],
                ["e4", "c5", "Nc3", "Nc6", "g3", "g6"],
            ],
            description="Practices Open Sicilian, Rossolimo, Alapin 2.c3, and Closed setups.",
        ),
        OpeningDrillInfo(
            eco="D06",
            name="1. d4 Queen's Pawn Branch (QGD / Slav / KID / Nimzo)",
            pgn="1. d4",
            category="Repertoire Branch",
            is_branch=True,
            variations=[
                ["d4", "d5", "c4", "e6", "Nc3", "Nf6"],
                ["d4", "d5", "c4", "c6", "Nf3", "Nf6"],
                ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7"],
                ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"],
                ["d4", "d5", "Bf4", "Nf6", "e3", "c5"],
            ],
            description="Branches across Classical QGD, Slav, King's Indian, Nimzo, and London.",
        ),
        OpeningDrillInfo(
            eco="C78",
            name="Ruy Lopez: Morphy Defense Branches",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4",
            category="Repertoire Branch",
            is_branch=True,
            variations=[
                ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7"],
                ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Nxe4"],
                ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "b5", "Bb3", "Bc5"],
            ],
            description="Trains Closed Spanish, Open Ruy Lopez (Nxe4), and Arkhangelsk branches.",
        ),
    ]


@router.post(
    "/sessions",
    response_model=CreateSparringSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_sparring_session(
    request: CreateSparringSessionRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> CreateSparringSessionResponse:
    mid_game = request.mid_game_prompting_enabled
    if (
        request.mode == SparringMode.opening_drill
        and "mid_game_prompting_enabled" not in request.model_fields_set
    ):
        mid_game = False

    opening_eco = request.opening.eco if request.opening else None
    opening_name = request.opening.name if request.opening else None
    opening_pgn = request.opening.pgn if request.opening else None
    initial_pgn: str | None = None
    validated_fen: str | None = None
    if request.initial_fen:
        try:
            custom_board = chess.Board(request.initial_fen.strip())
            validated_fen = custom_board.fen()
            if not opening_pgn:
                initial_pgn = str(chess.pgn.Game.from_board(custom_board))
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid initial_fen position",
            ) from exc
    if opening_pgn:
        pgn_game = chess.pgn.read_game(io.StringIO(opening_pgn))
        if pgn_game:
            initial_pgn = str(pgn_game)

    player_games = session.exec(select(Game).where(Game.player_id == current_player.id)).all()
    calibrated_elo = estimate_player_elo(player_games)

    weakness_profile: list[dict[str, object]] | None = None
    strength_profile: list[dict[str, object]] | None = None

    if request.mode in (SparringMode.weakness_targeting, SparringMode.strength_testing):
        _, strengths, weaknesses = compute_insights(player_games)

        if request.mode == SparringMode.weakness_targeting:
            weakness_profile = [
                {
                    "id": w.id,
                    "category": w.category,
                    "title": w.title,
                    "description": w.description,
                    "metric": w.metric,
                    "focus_area": w.focus_area,
                }
                for w in weaknesses
            ]
            if request.focus_area:
                existing = next(
                    (
                        w
                        for w in weakness_profile
                        if str(w.get("focus_area", "")).lower() == request.focus_area.lower()
                    ),
                    None,
                )
                if existing:
                    weakness_profile.remove(existing)
                    weakness_profile.insert(0, existing)
                else:
                    weakness_profile.insert(
                        0,
                        {
                            "id": "targeted-focus",
                            "category": "Tactical",
                            "title": f"Weakness: {request.focus_area}",
                            "description": f"Targeted weakness focus: {request.focus_area}",
                            "metric": "Targeted focus",
                            "focus_area": request.focus_area,
                        },
                    )
            elif not weakness_profile and request.pre_game_prompt:
                weakness_profile = [
                    {
                        "id": "prompt-focus",
                        "category": "Tactical",
                        "title": request.pre_game_prompt,
                        "description": request.pre_game_prompt,
                        "metric": "From prompt",
                        "focus_area": request.pre_game_prompt,
                    }
                ]

        elif request.mode == SparringMode.strength_testing:
            strength_profile = [
                {
                    "id": s.id,
                    "category": s.category,
                    "title": s.title,
                    "description": s.description,
                    "metric": s.metric,
                    "focus_area": s.focus_area,
                }
                for s in strengths
            ]
            if request.focus_area:
                existing = next(
                    (
                        s
                        for s in strength_profile
                        if str(s.get("focus_area", "")).lower() == request.focus_area.lower()
                    ),
                    None,
                )
                if existing:
                    strength_profile.remove(existing)
                    strength_profile.insert(0, existing)
                else:
                    strength_profile.insert(
                        0,
                        {
                            "id": "targeted-focus",
                            "category": "Strength",
                            "title": f"Strength: {request.focus_area}",
                            "description": f"Testing strength: {request.focus_area}",
                            "metric": "Targeted strength",
                            "focus_area": request.focus_area,
                        },
                    )
            elif not strength_profile and request.pre_game_prompt:
                strength_profile = [
                    {
                        "id": "prompt-focus",
                        "category": "Strength",
                        "title": request.pre_game_prompt,
                        "description": request.pre_game_prompt,
                        "metric": "From prompt",
                        "focus_area": request.pre_game_prompt,
                    }
                ]

    scouted_username: str | None = None
    scouted_elo: int = 1500

    if request.mode == SparringMode.opponent_informed:
        if not request.scouting_report_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="scouting_report_id is required for opponent_informed mode",
            )
        scout_report = session.get(ScoutingReport, request.scouting_report_id)
        if not scout_report:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Scouting report not found",
            )
        scouted_username = scout_report.scouted_username
        parsed_report = cast(dict[str, Any], json.loads(scout_report.report_data))
        scouted_elo = int(parsed_report.get("scouted_elo", parsed_report.get("elo", 1500)))
        scouted_repertoire = cast(dict[str, Any], parsed_report.get("repertoire", {}))
        weaknesses_list = cast(list[dict[str, Any]], parsed_report.get("weaknesses", []))
        opponent_submode = request.opponent_submode or "against_weaknesses"

        bias = await director_service.produce_initial_bias(
            mode=str(request.mode),
            pre_game_prompt=request.pre_game_prompt,
            player_rating=scouted_elo,
            weakness_profile=weaknesses_list,
            strength_profile=strength_profile,
            scouted_username=scouted_username,
            scouted_repertoire=scouted_repertoire,
            scouted_elo=scouted_elo,
            opponent_submode=opponent_submode,
            player_color=str(request.player_color),
        )
    else:
        bias = await director_service.produce_initial_bias(
            mode=str(request.mode),
            pre_game_prompt=request.pre_game_prompt,
            player_rating=calibrated_elo + request.relative_difficulty,
            weakness_profile=weakness_profile,
            strength_profile=strength_profile,
        )

    if request.opening and request.opening.variations:
        bias["opening_variations"] = request.opening.variations

    session_difficulty = (
        scouted_elo - 1500
        if request.mode == SparringMode.opponent_informed
        else request.relative_difficulty
    )

    sparring_session = SparringSession(
        player_id=current_player.id,
        mode=request.mode,
        focus_area=request.focus_area or (str(bias.get("focus")) if bias.get("focus") else None),
        relative_difficulty=session_difficulty,
        pre_game_prompt=request.pre_game_prompt,
        mid_game_prompting_enabled=mid_game,
        player_color=request.player_color,
        scouting_report_id=request.scouting_report_id,
        opponent_submode=request.opponent_submode,
        scouted_username=scouted_username,
        opening_eco=opening_eco
        or (str(bias.get("opening_eco")) if bias.get("opening_eco") else None),
        opening_name=opening_name
        or (str(bias.get("opening_name")) if bias.get("opening_name") else None),
        opening_pgn=opening_pgn,
        initial_fen=validated_fen,
        pgn=initial_pgn,
        director_bias=json.dumps(bias),
    )
    session.add(sparring_session)
    session.commit()
    session.refresh(sparring_session)

    return CreateSparringSessionResponse(
        session_id=sparring_session.id,
        director_bias=bias,
    )


def _pgn_progress(pgn_text: str | None) -> tuple[int, str | None]:
    """Return (ply count, current FEN) for a stored session PGN."""
    if not pgn_text:
        return 0, None
    pgn_game = chess.pgn.read_game(io.StringIO(pgn_text))
    if not pgn_game:
        return 0, None
    board = pgn_game.board()
    plies = 0
    for move in pgn_game.mainline_moves():
        board.push(move)
        plies += 1
    return plies, board.fen()


SessionStatusFilter = Literal["all", "active", "finished"]


@router.get("/sessions", response_model=list[SparringSessionSummary])
def list_sparring_sessions(
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
    status_filter: Annotated[SessionStatusFilter, Query(alias="status")] = "all",
) -> list[SparringSessionSummary]:
    rows = session.exec(
        select(SparringSession).where(SparringSession.player_id == current_player.id)
    ).all()
    if status_filter == "active":
        rows = [r for r in rows if r.result is None]
    elif status_filter == "finished":
        rows = [r for r in rows if r.result is not None]
    ordered = sorted(rows, key=lambda s: s.created_at, reverse=True)
    summaries: list[SparringSessionSummary] = []
    for s in ordered[:30]:
        plies, current_fen = _pgn_progress(s.pgn)
        summaries.append(
            SparringSessionSummary(
                id=s.id,
                mode=s.mode,
                focus_area=s.focus_area,
                relative_difficulty=s.relative_difficulty,
                player_color=s.player_color,
                scouted_username=s.scouted_username,
                opening_eco=s.opening_eco,
                opening_name=s.opening_name,
                result=s.result,
                move_count=plies,
                current_fen=current_fen,
                created_at=s.created_at,
                ended_at=s.ended_at,
            )
        )
    return summaries


@router.get("/sessions/{session_id}", response_model=SparringSession)
def get_sparring_session(
    session_id: uuid.UUID,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> SparringSession:
    stmt = select(SparringSession).where(
        SparringSession.id == session_id,
        SparringSession.player_id == current_player.id,
    )
    res = session.exec(stmt).first()
    if not res:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sparring session not found",
        )
    return res


@router.post(
    "/sessions/{session_id}/rematch",
    response_model=CreateSparringSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def rematch_sparring_session(
    session_id: uuid.UUID,
    request: RematchRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    session: Annotated[Session, Depends(get_session)],
) -> CreateSparringSessionResponse:
    """Start a new session with the same settings, optionally swapping colours."""
    original = session.exec(
        select(SparringSession).where(
            SparringSession.id == session_id,
            SparringSession.player_id == current_player.id,
        )
    ).first()
    if not original:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sparring session not found",
        )

    color = original.player_color
    if request.swap_colors:
        color = PlayerColor.black if color == PlayerColor.white else PlayerColor.white

    opening: OpeningDrillInfo | None = None
    if original.opening_eco and original.opening_name and original.opening_pgn:
        opening = OpeningDrillInfo(
            eco=original.opening_eco,
            name=original.opening_name,
            pgn=original.opening_pgn,
        )

    new_request = CreateSparringSessionRequest(
        mode=original.mode,
        focus_area=original.focus_area,
        relative_difficulty=original.relative_difficulty,
        pre_game_prompt=original.pre_game_prompt,
        mid_game_prompting_enabled=original.mid_game_prompting_enabled,
        player_color=color,
        scouting_report_id=original.scouting_report_id,
        opponent_submode=original.opponent_submode,
        scouted_username=original.scouted_username,
        initial_fen=original.initial_fen,
        opening=opening,
    )
    return await create_sparring_session(new_request, current_player, session)


async def _load_board_and_bias(
    sparring_session: SparringSession,
) -> tuple[chess.Board, list[str], list[str], dict[str, object]]:
    board = chess.Board()
    initial_moves: list[str] = []
    if sparring_session.pgn:
        pgn_game = chess.pgn.read_game(io.StringIO(sparring_session.pgn))
        if pgn_game:
            board = pgn_game.board()
            for m in pgn_game.mainline_moves():
                initial_moves.append(board.san(m))
                board.push(m)
    move_history = list(initial_moves)

    bias: dict[str, object]
    if sparring_session.director_bias:
        try:
            parsed_bias = json.loads(sparring_session.director_bias)
            bias = cast(dict[str, object], parsed_bias) if isinstance(parsed_bias, dict) else {}
        except Exception:
            bias = await director_service.produce_initial_bias(
                mode=str(sparring_session.mode),
                pre_game_prompt=sparring_session.pre_game_prompt,
                player_rating=1500 + sparring_session.relative_difficulty,
            )
    else:
        bias = await director_service.produce_initial_bias(
            mode=str(sparring_session.mode),
            pre_game_prompt=sparring_session.pre_game_prompt,
            player_rating=1500 + sparring_session.relative_difficulty,
        )
    return board, move_history, initial_moves, bias


def _target_elo_from_bias(
    bias: dict[str, object], sparring_session: SparringSession
) -> int:
    raw = bias.get("target_elo")
    if isinstance(raw, (int, float)) and raw:
        return int(raw)
    return 1500 + sparring_session.relative_difficulty


def _ended_session_event(
    db_session: Session, sparring_session: SparringSession
) -> dict[str, object]:
    event: dict[str, object] = {
        "type": "game_over",
        "result": sparring_session.result,
        "reason": "Game ended",
    }
    saved = find_saved_game(db_session, sparring_session)
    if saved:
        event["game_id"] = str(saved.id)
    return event


def _is_player_turn(board: chess.Board, sparring_session: SparringSession) -> bool:
    return (
        board.turn == chess.WHITE and sparring_session.player_color == PlayerColor.white
    ) or (board.turn == chess.BLACK and sparring_session.player_color == PlayerColor.black)


async def _init_session_events(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
    move_history: list[str],
    initial_moves: list[str],
    bias: dict[str, object],
) -> tuple[list[dict[str, object]], bool]:
    if sparring_session.result:
        return [_ended_session_event(db_session, sparring_session)], True

    events: list[dict[str, object]] = [
        {
            "type": "init",
            "fen": board.fen(),
            "turn": "white" if board.turn == chess.WHITE else "black",
            "initial_moves": initial_moves,
            "opening_name": sparring_session.opening_name,
            "director_bias": {
                k: v for k, v in bias.items() if k not in ("_pending_bias", "_blend_factor")
            },
            "scouted_username": sparring_session.scouted_username,
            "mode": sparring_session.mode,
        }
    ]

    if not _is_player_turn(board, sparring_session) and not board.is_game_over():
        engine_san = await engine_service.get_move(
            board.fen(),
            target_elo=_target_elo_from_bias(bias, sparring_session),
            bias=bias,
            move_history=move_history,
        )
        move = board.parse_san(engine_san)
        canonical_san = board.san(move)
        board.push(move)
        move_history.append(canonical_san)
        pgn_game = chess.pgn.Game.from_board(board)
        sparring_session.pgn = str(pgn_game)
        db_session.add(sparring_session)
        db_session.commit()
        events.append({"type": "move", "san": canonical_san, "fen": board.fen()})

    return events, False


async def _process_move_turn(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
    move_history: list[str],
    san: object,
    bias: dict[str, object],
    pending_bias: dict[str, Any] | None,
    blend_factor: float,
    persist_pending: bool = False,
) -> tuple[
    list[dict[str, object]],
    bool,
    dict[str, object],
    dict[str, Any] | None,
    float,
]:
    if not isinstance(san, str):
        return (
            [{"type": "error", "message": "Missing or invalid SAN move"}],
            False,
            bias,
            pending_bias,
            blend_factor,
        )

    try:
        move = board.parse_san(san)
    except ValueError:
        return (
            [{"type": "error", "message": f"Illegal move: {san}"}],
            False,
            bias,
            pending_bias,
            blend_factor,
        )

    canonical_player_san = board.san(move)
    board.push(move)
    move_history.append(canonical_player_san)
    events: list[dict[str, object]] = [
        {"type": "move", "san": canonical_player_san, "fen": board.fen()}
    ]

    if board.is_game_over():
        result = _get_game_result(board)
        reason = _get_game_over_reason(board)
        pgn_game = chess.pgn.Game.from_board(board)
        pgn_game.headers["Result"] = result
        saved_game = save_completed_game(db_session, sparring_session, str(pgn_game), result)
        events.append(
            {
                "type": "game_over",
                "result": result,
                "reason": reason,
                "game_id": str(saved_game.id),
            }
        )
        return events, True, bias, pending_bias, blend_factor

    active_bias: dict[str, Any] = dict(bias)
    next_bias = dict(bias)
    next_pending = pending_bias
    next_blend = blend_factor
    if next_pending is not None:
        next_blend = min(1.0, next_blend + 0.25)
        active_bias = blend_bias(
            {k: v for k, v in next_bias.items() if not str(k).startswith("_")},
            next_pending,
            next_blend,
        )
        if next_blend >= 1.0:
            next_bias = dict(next_pending)
            next_pending = None
            next_blend = 0.0
        to_save: dict[str, Any] = dict(active_bias if next_pending is not None else next_bias)
        if persist_pending and next_pending is not None:
            to_save["_pending_bias"] = next_pending
            to_save["_blend_factor"] = next_blend
        sparring_session.director_bias = json.dumps(to_save)
        db_session.add(sparring_session)
        db_session.commit()

    engine_san = await engine_service.get_move(
        board.fen(),
        target_elo=_target_elo_from_bias(cast(dict[str, object], active_bias), sparring_session),
        bias=active_bias,
        move_history=move_history,
    )
    engine_move = board.parse_san(engine_san)
    canonical_engine_san = board.san(engine_move)
    board.push(engine_move)
    move_history.append(canonical_engine_san)
    events.append({"type": "move", "san": canonical_engine_san, "fen": board.fen()})

    if board.is_game_over():
        result = _get_game_result(board)
        reason = _get_game_over_reason(board)
        pgn_game = chess.pgn.Game.from_board(board)
        pgn_game.headers["Result"] = result
        saved_game = save_completed_game(db_session, sparring_session, str(pgn_game), result)
        events.append(
            {
                "type": "game_over",
                "result": result,
                "reason": reason,
                "game_id": str(saved_game.id),
            }
        )
        return events, True, next_bias, next_pending, next_blend

    pgn_game = chess.pgn.Game.from_board(board)
    sparring_session.pgn = str(pgn_game)
    db_session.add(sparring_session)
    db_session.commit()
    return events, False, next_bias, next_pending, next_blend


def _process_resign(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
) -> dict[str, object]:
    result = "0-1" if sparring_session.player_color == PlayerColor.white else "1-0"
    pgn_game = chess.pgn.Game.from_board(board)
    pgn_game.headers["Result"] = result
    saved_game = save_completed_game(db_session, sparring_session, str(pgn_game), result)
    return {
        "type": "game_over",
        "result": result,
        "reason": "Resignation",
        "game_id": str(saved_game.id),
    }


def _san_history(board: chess.Board) -> list[str]:
    replay = board.root()
    sans: list[str] = []
    for move in board.move_stack:
        sans.append(replay.san(move))
        replay.push(move)
    return sans


def _process_takeback(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
    move_history: list[str],
) -> dict[str, object]:
    outcome = take_back_last_move(board, sparring_session.player_color)
    if not outcome.ok:
        return {"type": "takeback_refused", "reason": outcome.reason}

    move_history[:] = _san_history(board)
    sparring_session.pgn = str(chess.pgn.Game.from_board(board)) if board.move_stack else None
    db_session.add(sparring_session)
    db_session.commit()
    return {
        "type": "takeback",
        "fen": board.fen(),
        "start_fen": board.root().fen(),
        "moves": list(move_history),
        "undone": outcome.undone,
        "turn": "white" if board.turn == chess.WHITE else "black",
    }


def _process_timeout(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
) -> dict[str, object]:
    """The player's clock ran out.

    Under the usual rule the game is drawn instead of lost when the engine could
    not possibly checkmate with the material it has left.
    """
    engine_color = (
        chess.BLACK if sparring_session.player_color == PlayerColor.white else chess.WHITE
    )
    if board.has_insufficient_material(engine_color):
        result = "1/2-1/2"
        reason = "Timeout vs insufficient material"
    else:
        result = "0-1" if sparring_session.player_color == PlayerColor.white else "1-0"
        reason = "Lost on time"
    pgn_game = chess.pgn.Game.from_board(board)
    pgn_game.headers["Result"] = result
    pgn_game.headers["Termination"] = "time forfeit"
    saved_game = save_completed_game(db_session, sparring_session, str(pgn_game), result)
    return {
        "type": "game_over",
        "result": result,
        "reason": reason,
        "game_id": str(saved_game.id),
    }


def _process_draw_offer(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
    bias: dict[str, object],
) -> dict[str, object]:
    decision = evaluate_draw_offer(
        board,
        sparring_session.player_color,
        target_elo=_target_elo_from_bias(bias, sparring_session),
    )
    if not decision.accepted:
        return {"type": "draw_declined", "reason": decision.reason}

    result = "1/2-1/2"
    pgn_game = chess.pgn.Game.from_board(board)
    pgn_game.headers["Result"] = result
    saved_game = save_completed_game(db_session, sparring_session, str(pgn_game), result)
    return {
        "type": "game_over",
        "result": result,
        "reason": "Draw by agreement",
        "game_id": str(saved_game.id),
    }


async def _process_hint(
    db_session: Session,
    sparring_session: SparringSession,
    board: chess.Board,
    bias: dict[str, object],
    req_tier: object,
    current_ply_delivered_tier: int,
) -> tuple[int, dict[str, object]]:
    target_tier: int = (
        int(cast(int, req_tier)) if req_tier is not None else current_ply_delivered_tier + 1
    )

    if current_ply_delivered_tier >= 4:
        return current_ply_delivered_tier, {
            "type": "hint_unavailable",
            "reason": "already_at_max",
        }

    if target_tier != current_ply_delivered_tier + 1:
        return current_ply_delivered_tier, {
            "type": "hint_unavailable",
            "reason": "previous_tier_required",
        }

    player_rating = _target_elo_from_bias(bias, sparring_session)
    eval_info: dict[str, object] | None = None
    if target_tier in (3, 4):
        eval_info = await engine_service.evaluate_position(board.fen())

    if target_tier == 1:
        hint_result = await director_service.generate_hint_tier_1(
            fen=board.fen(),
            player_rating=player_rating,
        )
    elif target_tier == 2:
        candidate_moves = [board.san(m) for m in list(board.legal_moves)[:10]]
        hint_result = await director_service.generate_hint_tier_2(
            fen=board.fen(),
            player_rating=player_rating,
            candidate_moves=candidate_moves,
        )
    elif target_tier == 3:
        hint_result = await director_service.generate_hint_tier_3(
            fen=board.fen(),
            player_rating=player_rating,
            evaluation=eval_info,
        )
    else:
        best_san: str | None = None
        if eval_info:
            raw_best = eval_info.get("best_move")
            if raw_best:
                best_san = str(raw_best)
        if not best_san:
            best_san = await engine_service.get_move(board.fen(), target_elo=2500)
        hint_result = await director_service.generate_hint_tier_4(
            fen=board.fen(),
            player_rating=player_rating,
            evaluation=eval_info,
            best_move=best_san,
        )

    hint_event = HintEvent(
        session_id=sparring_session.id,
        ply=len(board.move_stack),
        tier=target_tier,
    )
    db_session.add(hint_event)
    db_session.commit()

    hint_payload: dict[str, object] = {
        "type": "hint",
        "tier": target_tier,
        "text": hint_result.get("text", ""),
    }
    if "move" in hint_result:
        hint_payload["move"] = hint_result["move"]
    if "justification" in hint_result:
        hint_payload["justification"] = hint_result["justification"]
    return target_tier, hint_payload


@router.post("/sessions/{session_id}/action", response_model=SparringActionResponse)
async def post_sparring_action(
    session_id: uuid.UUID,
    request: SparringActionRequest,
    current_player: Annotated[Player, Depends(get_current_player)],
    db_session: Annotated[Session, Depends(get_session)],
) -> SparringActionResponse:
    stmt = select(SparringSession).where(
        SparringSession.id == session_id,
        SparringSession.player_id == current_player.id,
    )
    sparring_session = db_session.exec(stmt).first()
    if not sparring_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sparring session not found",
        )

    board, move_history, initial_moves, bias = await _load_board_and_bias(sparring_session)

    if request.type == "init":
        events, _ = await _init_session_events(
            db_session, sparring_session, board, move_history, initial_moves, bias
        )
        return SparringActionResponse(events=events)

    if sparring_session.result:
        return SparringActionResponse(
            events=[_ended_session_event(db_session, sparring_session)]
        )

    if request.type == "move":
        raw_pending = bias.get("_pending_bias")
        pending_bias = (
            cast(dict[str, Any], raw_pending) if isinstance(raw_pending, dict) else None
        )
        raw_blend = bias.get("_blend_factor", 0.0)
        blend_factor = float(raw_blend) if isinstance(raw_blend, (int, float)) else 0.0
        events, _, _, _, _ = await _process_move_turn(
            db_session,
            sparring_session,
            board,
            move_history,
            request.san,
            bias,
            pending_bias,
            blend_factor,
            persist_pending=True,
        )
        return SparringActionResponse(events=events)

    if request.type == "resign":
        return SparringActionResponse(
            events=[_process_resign(db_session, sparring_session, board)]
        )

    if request.type == "takeback":
        return SparringActionResponse(
            events=[_process_takeback(db_session, sparring_session, board, move_history)]
        )

    if request.type == "timeout":
        return SparringActionResponse(
            events=[_process_timeout(db_session, sparring_session, board)]
        )

    if request.type == "draw_offer":
        return SparringActionResponse(
            events=[_process_draw_offer(db_session, sparring_session, board, bias)]
        )

    if request.type == "prompt":
        if not sparring_session.mid_game_prompting_enabled:
            return SparringActionResponse(
                events=[{"type": "error", "message": "mid_game_prompting_disabled"}]
            )
        prompt_text = str(request.text or "")
        clean_bias = {k: v for k, v in bias.items() if not str(k).startswith("_")}
        new_bias = await director_service.produce_midgame_bias(
            fen=board.fen(),
            move_history=move_history,
            prompt=prompt_text,
            current_bias=clean_bias,
        )
        stored = dict(clean_bias)
        stored["_pending_bias"] = new_bias
        stored["_blend_factor"] = 0.0
        sparring_session.director_bias = json.dumps(stored)
        db_session.add(sparring_session)
        db_session.commit()
        return SparringActionResponse(
            events=[{"type": "prompt_acknowledged", "text": prompt_text}]
        )

    if request.type == "hint_request":
        _, hint_payload = await _process_hint(
            db_session,
            sparring_session,
            board,
            bias,
            request.tier,
            request.current_ply_tier,
        )
        return SparringActionResponse(events=[hint_payload])

    return SparringActionResponse(
        events=[{"type": "error", "message": f"Unknown message type: {request.type}"}]
    )


@ws_router.websocket("/ws/sparring/{session_id}")
async def websocket_sparring(
    websocket: WebSocket,
    session_id: uuid.UUID,
    token: str | None = None,
) -> None:
    token_str = token or websocket.query_params.get("token")
    auth_header = websocket.headers.get("authorization")
    if not token_str and auth_header and auth_header.startswith("Bearer "):
        token_str = auth_header[7:]

    if token_str:
        try:
            payload = decode_jwt(
                token_str, settings.jwt_secret, algorithms=[settings.jwt_algorithm]
            )
            sub = str(payload.get("sub") or "")
            if not sub:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid token")
                return
            _ = uuid.UUID(sub)
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid token")
            return

    await websocket.accept()

    # We use database.engine dynamically so overridden engine in tests works
    with Session(database.engine) as db_session:
        stmt = select(SparringSession).where(SparringSession.id == session_id)
        sparring_session = db_session.exec(stmt).first()
        if not sparring_session:
            await websocket.send_json({"type": "error", "message": "Sparring session not found"})
            await websocket.close()
            return

        board, move_history, initial_moves, bias = await _load_board_and_bias(sparring_session)
        init_events, ended = await _init_session_events(
            db_session, sparring_session, board, move_history, initial_moves, bias
        )
        for ev in init_events:
            await websocket.send_json(ev)
        if ended:
            return

        current_ply_delivered_tier: int = 0
        pending_bias: dict[str, Any] | None = None
        blend_factor: float = 0.0

        try:
            while True:
                data: dict[str, Any] = await websocket.receive_json()
                msg_type = data.get("type")

                if msg_type == "move":
                    events, move_ended, bias, pending_bias, blend_factor = await _process_move_turn(
                        db_session,
                        sparring_session,
                        board,
                        move_history,
                        data.get("san"),
                        bias,
                        pending_bias,
                        blend_factor,
                        persist_pending=False,
                    )
                    current_ply_delivered_tier = 0
                    for ev in events:
                        await websocket.send_json(ev)
                    if move_ended:
                        break

                elif msg_type == "resign":
                    await websocket.send_json(
                        _process_resign(db_session, sparring_session, board)
                    )
                    break

                elif msg_type == "takeback":
                    await websocket.send_json(
                        _process_takeback(db_session, sparring_session, board, move_history)
                    )
                    current_ply_delivered_tier = 0

                elif msg_type == "timeout":
                    await websocket.send_json(
                        _process_timeout(db_session, sparring_session, board)
                    )
                    break

                elif msg_type == "draw_offer":
                    draw_event = _process_draw_offer(db_session, sparring_session, board, bias)
                    await websocket.send_json(draw_event)
                    if draw_event["type"] == "game_over":
                        break

                elif msg_type == "prompt":
                    if not sparring_session.mid_game_prompting_enabled:
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": "mid_game_prompting_disabled",
                            }
                        )
                        continue
                    prompt_text = str(data.get("text", ""))
                    pending_bias = await director_service.produce_midgame_bias(
                        fen=board.fen(),
                        move_history=move_history,
                        prompt=prompt_text,
                        current_bias=bias,
                    )
                    blend_factor = 0.0
                    await websocket.send_json(
                        {
                            "type": "prompt_acknowledged",
                            "text": prompt_text,
                        }
                    )

                elif msg_type == "hint_request":
                    current_ply_delivered_tier, hint_payload = await _process_hint(
                        db_session,
                        sparring_session,
                        board,
                        bias,
                        data.get("tier"),
                        current_ply_delivered_tier,
                    )
                    await websocket.send_json(hint_payload)

                else:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Unknown message type: {msg_type}",
                        }
                    )

        except WebSocketDisconnect:
            pass


def _get_game_result(board: chess.Board) -> str:
    if board.is_checkmate():
        return "0-1" if board.turn == chess.WHITE else "1-0"
    return "1/2-1/2"


def _get_game_over_reason(board: chess.Board) -> str:
    if board.is_checkmate():
        return "Checkmate"
    if board.is_stalemate():
        return "Stalemate"
    if board.is_insufficient_material():
        return "Insufficient Material"
    if board.is_seventyfive_moves() or board.is_fivefold_repetition():
        return "Draw rule"
    return "Draw"
