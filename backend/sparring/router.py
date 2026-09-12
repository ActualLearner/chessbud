import io
import json
import uuid
from typing import Annotated, Any, cast

import chess
import chess.pgn
from jose import jwt
from backend.auth.deps import get_current_player
from backend.core import database
from backend.core.config import settings
from backend.core.database import get_session
from backend.data_sources.models import Game, PlayerColor
from backend.director.service import director_service
from backend.engine.service import engine_service
from backend.insights.engine import compute_insights
from backend.players.models import Player
from backend.scouting.models import ScoutingReport
from backend.sparring.models import (
    CreateSparringSessionRequest,
    CreateSparringSessionResponse,
    HintEvent,
    OpeningDrillInfo,
    SparringMode,
    SparringSession,
)
from backend.sparring.bias import blend_bias
from backend.sparring.service import save_completed_game
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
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
        ),
        OpeningDrillInfo(
            eco="B12",
            name="Caro-Kann Defense: Advance Variation",
            pgn="1. e4 c6 2. d4 d5 3. e5 Bf5",
        ),
        OpeningDrillInfo(
            eco="C50",
            name="Italian Game: Giuoco Piano",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5",
        ),
        OpeningDrillInfo(
            eco="C65",
            name="Ruy Lopez: Berlin Defense",
            pgn="1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6",
        ),
        OpeningDrillInfo(
            eco="D30",
            name="Queen's Gambit Declined",
            pgn="1. d4 d5 2. c4 e6",
        ),
        OpeningDrillInfo(
            eco="E60",
            name="King's Indian Defense",
            pgn="1. d4 Nf6 2. c4 g6",
        ),
        OpeningDrillInfo(
            eco="C00",
            name="French Defense",
            pgn="1. e4 e6",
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
    if opening_pgn:
        pgn_game = chess.pgn.read_game(io.StringIO(opening_pgn))
        if pgn_game:
            initial_pgn = str(pgn_game)

    weakness_profile: list[dict[str, object]] | None = None
    strength_profile: list[dict[str, object]] | None = None

    if request.mode in (SparringMode.weakness_targeting, SparringMode.strength_testing):
        games = session.exec(select(Game).where(Game.player_id == current_player.id)).all()
        _, strengths, weaknesses = compute_insights(games)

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
            player_rating=1500 + request.relative_difficulty,
            weakness_profile=weakness_profile,
            strength_profile=strength_profile,
        )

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
            payload = jwt.decode(token_str, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
            sub = payload.get("sub")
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

        # Prepare board
        board = chess.Board()
        if sparring_session.pgn:
            pgn_game = chess.pgn.read_game(io.StringIO(sparring_session.pgn))
            if pgn_game:
                board = pgn_game.board()
                for m in pgn_game.mainline_moves():
                    board.push(m)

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

        if sparring_session.result:
            await websocket.send_json(
                {
                    "type": "game_over",
                    "result": sparring_session.result,
                    "reason": "Game ended",
                }
            )
            return

        # Send initial state
        await websocket.send_json(
            {
                "type": "init",
                "fen": board.fen(),
                "turn": "white" if board.turn == chess.WHITE else "black",
                "director_bias": bias,
                "scouted_username": sparring_session.scouted_username,
                "mode": sparring_session.mode,
            }
        )

        # If engine plays White and board is at start
        is_player_turn = (
            board.turn == chess.WHITE and sparring_session.player_color == PlayerColor.white
        ) or (board.turn == chess.BLACK and sparring_session.player_color == PlayerColor.black)

        if not is_player_turn and not board.is_game_over():
            target_elo = (
                int(cast(int, bias["target_elo"]))
                if "target_elo" in bias and bias["target_elo"]
                else (1500 + sparring_session.relative_difficulty)
            )
            engine_san = await engine_service.get_move(
                board.fen(),
                target_elo=target_elo,
                bias=bias,
            )
            move = board.parse_san(engine_san)
            board.push(move)
            pgn_game = chess.pgn.Game.from_board(board)
            sparring_session.pgn = str(pgn_game)
            db_session.add(sparring_session)
            db_session.commit()
            await websocket.send_json(
                {
                    "type": "move",
                    "san": engine_san,
                    "fen": board.fen(),
                }
            )

        current_ply_delivered_tier: int = 0
        pending_bias: dict[str, Any] | None = None
        blend_factor: float = 0.0

        try:
            while True:
                data: dict[str, Any] = await websocket.receive_json()
                msg_type = data.get("type")

                if msg_type == "move":
                    san = data.get("san")
                    if not isinstance(san, str):
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": "Missing or invalid SAN move",
                            }
                        )
                        continue

                    try:
                        move = board.parse_san(san)
                    except ValueError:
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": f"Illegal move: {san}",
                            }
                        )
                        continue

                    board.push(move)
                    current_ply_delivered_tier = 0
                    await websocket.send_json(
                        {
                            "type": "move",
                            "san": san,
                            "fen": board.fen(),
                        }
                    )

                    if board.is_game_over():
                        result = _get_game_result(board)
                        reason = _get_game_over_reason(board)
                        pgn_game = chess.pgn.Game.from_board(board)
                        pgn_game.headers["Result"] = result
                        save_completed_game(db_session, sparring_session, str(pgn_game), result)
                        await websocket.send_json(
                            {
                                "type": "game_over",
                                "result": result,
                                "reason": reason,
                            }
                        )
                        break

                    # Engine move
                    active_bias = bias
                    if pending_bias is not None:
                        blend_factor = min(1.0, blend_factor + 0.25)
                        active_bias = blend_bias(bias, pending_bias, blend_factor)
                        if blend_factor >= 1.0:
                            bias = pending_bias
                            pending_bias = None
                            blend_factor = 0.0
                        sparring_session.director_bias = json.dumps(
                            active_bias if pending_bias is not None else bias
                        )
                        db_session.add(sparring_session)
                        db_session.commit()

                    target_elo = (
                        int(cast(int, active_bias["target_elo"]))
                        if "target_elo" in active_bias and active_bias["target_elo"]
                        else (1500 + sparring_session.relative_difficulty)
                    )
                    engine_san = await engine_service.get_move(
                        board.fen(),
                        target_elo=target_elo,
                        bias=active_bias,
                    )
                    engine_move = board.parse_san(engine_san)
                    board.push(engine_move)
                    current_ply_delivered_tier = 0
                    await websocket.send_json(
                        {
                            "type": "move",
                            "san": engine_san,
                            "fen": board.fen(),
                        }
                    )

                    if board.is_game_over():
                        result = _get_game_result(board)
                        reason = _get_game_over_reason(board)
                        pgn_game = chess.pgn.Game.from_board(board)
                        pgn_game.headers["Result"] = result
                        save_completed_game(db_session, sparring_session, str(pgn_game), result)
                        await websocket.send_json(
                            {
                                "type": "game_over",
                                "result": result,
                                "reason": reason,
                            }
                        )
                        break
                    else:
                        pgn_game = chess.pgn.Game.from_board(board)
                        sparring_session.pgn = str(pgn_game)
                        db_session.add(sparring_session)
                        db_session.commit()

                elif msg_type == "resign":
                    result = "0-1" if sparring_session.player_color == PlayerColor.white else "1-0"
                    pgn_game = chess.pgn.Game.from_board(board)
                    pgn_game.headers["Result"] = result
                    save_completed_game(db_session, sparring_session, str(pgn_game), result)
                    await websocket.send_json(
                        {
                            "type": "game_over",
                            "result": result,
                            "reason": "Resignation",
                        }
                    )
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
                    move_hist = [board.san(m) for m in board.move_stack]
                    new_bias = await director_service.produce_midgame_bias(
                        fen=board.fen(),
                        move_history=move_hist,
                        prompt=prompt_text,
                        current_bias=bias,
                    )
                    pending_bias = new_bias
                    blend_factor = 0.0
                    await websocket.send_json(
                        {
                            "type": "prompt_acknowledged",
                            "text": prompt_text,
                        }
                    )

                elif msg_type == "hint_request":
                    req_tier = data.get("tier")
                    target_tier: int = (
                        int(req_tier) if req_tier is not None else current_ply_delivered_tier + 1
                    )

                    if current_ply_delivered_tier >= 4:
                        await websocket.send_json(
                            {
                                "type": "hint_unavailable",
                                "reason": "already_at_max",
                            }
                        )
                        continue

                    if target_tier != current_ply_delivered_tier + 1:
                        await websocket.send_json(
                            {
                                "type": "hint_unavailable",
                                "reason": "previous_tier_required",
                            }
                        )
                        continue

                    player_rating = 1500 + sparring_session.relative_difficulty

                    # Evaluate position for Tier 3 and 4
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
                    else:  # target_tier == 4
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

                    current_ply_delivered_tier = target_tier

                    # Record HintEvent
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
