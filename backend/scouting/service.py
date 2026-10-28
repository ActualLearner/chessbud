# pyright: reportPrivateImportUsage=false, reportUnknownMemberType=false
from collections import Counter, defaultdict
from datetime import UTC, datetime
from typing import Any, cast

from backend.core.openings import resolve_opening_label
from backend.data_sources.clients.chessdotcom import ChessDotComClient
from backend.data_sources.clients.lichess import LichessClient
from backend.data_sources.models import (
    CONFIDENCE_HIGH_THRESHOLD,
    CONFIDENCE_LOW_THRESHOLD,
    Game,
    PlayerColor,
    game_is_loss,
    game_is_win,
)
from backend.data_sources.parser import ParsedGameData, extract_player_clocks
from backend.director.service import director_service
from backend.insights.engine import detect_tactical_motifs
from backend.scouting.models import (
    HeadToHeadComparison,
    RepertoireData,
    RepertoireEntry,
    ScoutingConfidence,
    ScoutingPlatform,
    ScoutingReport,
    WeaknessItem,
)
from sqlmodel import Session, select


def compute_confidence(game_count: int) -> ScoutingConfidence:
    if game_count < CONFIDENCE_LOW_THRESHOLD:
        return ScoutingConfidence.low
    if game_count < CONFIDENCE_HIGH_THRESHOLD:
        return ScoutingConfidence.moderate
    return ScoutingConfidence.high


def estimate_scouted_elo(games: list[ParsedGameData], default_elo: int = 1500) -> int:
    elos = [g.player_elo for g in games[:20] if g.player_elo is not None]
    if not elos:
        return default_elo
    return round(sum(elos) / len(elos))


def compute_repertoire(games: list[ParsedGameData]) -> RepertoireData:
    white_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"eco": "", "name": "", "total": 0, "wins": 0, "lines": Counter()}
    )
    black_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"eco": "", "name": "", "total": 0, "wins": 0, "lines": Counter()}
    )

    for g in games:
        eco = g.opening_eco or "A00"
        name = resolve_opening_label(g.opening_name, g.opening_eco)
        key = f"{eco}:{name}"
        is_win = game_is_win(g.result, g.player_color)

        target = white_stats if g.player_color == PlayerColor.white else black_stats
        target[key]["eco"] = eco
        target[key]["name"] = name
        target[key]["total"] += 1
        if is_win:
            target[key]["wins"] += 1
        if g.moves_san:
            color_moves = (
                g.moves_san[0::2] if g.player_color == PlayerColor.white else g.moves_san[1::2]
            )
            if color_moves:
                line_key = tuple(color_moves[:6])
                cast(Counter[tuple[str, ...]], target[key]["lines"])[line_key] += 1

    def _to_entries(stats_map: dict[str, dict[str, Any]]) -> list[RepertoireEntry]:
        entries: list[RepertoireEntry] = []
        for item in stats_map.values():
            tot = cast(int, item["total"])
            w = cast(int, item["wins"])
            win_rate = round((w / tot) * 100.0, 1) if tot > 0 else 0.0
            lines = cast(Counter[tuple[str, ...]], item["lines"])
            top_line = list(lines.most_common(1)[0][0]) if lines else []
            entries.append(
                RepertoireEntry(
                    eco=str(item["eco"]),
                    name=str(item["name"]),
                    frequency=tot,
                    win_rate=win_rate,
                    moves=top_line,
                )
            )
        entries.sort(key=lambda e: e.frequency, reverse=True)
        return entries

    return RepertoireData(
        white=_to_entries(white_stats),
        black=_to_entries(black_stats),
    )


def compute_scouted_weaknesses(games: list[ParsedGameData]) -> list[WeaknessItem]:
    weaknesses: list[WeaknessItem] = []
    loss_openings: dict[str, dict[str, int]] = defaultdict(lambda: {"losses": 0, "total": 0})
    hanging_missed = 0
    pin_positions = 0
    time_scrambles = 0

    for g in games:
        op = resolve_opening_label(g.opening_name, g.opening_eco)
        loss_openings[op]["total"] += 1
        if game_is_loss(g.result, g.player_color):
            loss_openings[op]["losses"] += 1

        motifs = detect_tactical_motifs(g.pgn, g.player_color)
        hanging_missed += motifs.get("hanging_piece_missed", 0)
        pin_positions += motifs.get("positions_with_pin", 0)

        clocks = extract_player_clocks(g.pgn, g.player_color)
        if clocks and min(clocks) < 25.0:
            time_scrambles += 1

    for op, data in loss_openings.items():
        if data["total"] >= 1 and (data["losses"] / data["total"]) >= 0.5:
            rate = round((data["losses"] / data["total"]) * 100.0, 1)
            weaknesses.append(
                WeaknessItem(
                    category="Opening Defense",
                    title=f"Struggles against {op}",
                    metric=f"{rate}% loss rate ({data['losses']}/{data['total']} games)",
                    description=f"Frequently loses when contesting {op} structures.",
                    focus_area=op,
                )
            )

    if hanging_missed >= 2:
        weaknesses.append(
            WeaknessItem(
                category="Tactical Blind Spot",
                title="Drops undefended pieces in complications",
                metric=f"{hanging_missed} hanging-piece oversight(s)",
                description="Misses tactical captures or leaves loose pieces in sharp positions.",
                focus_area="Tactical Complications & Loose Pieces",
            )
        )

    if pin_positions >= 3:
        weaknesses.append(
            WeaknessItem(
                category="King Safety",
                title="Susceptible to absolute pins",
                metric=f"{pin_positions} pinned-piece position(s)",
                description="Delays castling or allows early diagonal/file pins.",
                focus_area="Exploiting Pins & Open Files",
            )
        )

    if time_scrambles >= 2:
        weaknesses.append(
            WeaknessItem(
                category="Time Management",
                title="Prone to clock pressure",
                metric=f"{time_scrambles} game(s) under 25s",
                description="Consumes clock early and faces time trouble in complex endgames.",
                focus_area="Complicating Positions Early",
            )
        )

    return weaknesses[:4]


def compute_head_to_head(
    scouted_games: list[ParsedGameData],
    player_games: list[Game],
) -> HeadToHeadComparison:
    scouted_wins = sum(1 for g in scouted_games if game_is_win(g.result, g.player_color))
    scouted_losses = sum(1 for g in scouted_games if game_is_loss(g.result, g.player_color))
    scouted_draws = max(0, len(scouted_games) - scouted_wins - scouted_losses)

    scouted_rate = round((scouted_wins / len(scouted_games)) * 100.0, 1) if scouted_games else 50.0
    draw_rate = round((scouted_draws / len(scouted_games)) * 100.0, 1) if scouted_games else 0.0

    player_wins = sum(1 for g in player_games if game_is_win(g.result, g.player_color))
    player_rate = round((player_wins / len(player_games)) * 100.0, 1) if player_games else 50.0

    scouted_openings = {g.opening_eco for g in scouted_games if g.opening_eco}
    player_openings = {g.opening_eco for g in player_games if g.opening_eco}
    overlap = sorted(scouted_openings.intersection(player_openings))

    if scouted_rate > player_rate:
        style = "Opponent holds higher historical conversion; solid preparation required."
    else:
        style = "You hold favorable win rates; aggressive tactical pressure recommended."

    return HeadToHeadComparison(
        scouted_win_rate=scouted_rate,
        player_win_rate=player_rate,
        draw_rate=draw_rate,
        total_games=len(scouted_games),
        opening_overlap=overlap,
        summary=style,
    )


async def generate_matchup_summary(
    scouted_username: str,
    repertoire: RepertoireData,
    weaknesses: list[WeaknessItem],
    head_to_head: HeadToHeadComparison,
) -> str:
    top_white = repertoire.white[0].name if repertoire.white else "e4 lines"
    top_black = repertoire.black[0].name if repertoire.black else "c5 lines"
    top_weakness = weaknesses[0].title if weaknesses else "tactical complications"

    _fallback = (
        f"Matchup Strategy against {scouted_username}: The scouted opponent relies on "
        f"{top_white} as White and {top_black} as Black. They show clear vulnerabilities "
        f"in {top_weakness}. Recommended game plan: Target their preferred pawn structures "
        f"early, dispute key open files, and exploit tactical inaccuracies in the middlegame."
    )

    if not director_service.client:
        return _fallback

    try:
        client = director_service.client
        assert client is not None
        h2h_scouted = head_to_head.scouted_win_rate
        h2h_player = head_to_head.player_win_rate
        weakness_titles = ", ".join(w.title for w in weaknesses)
        prompt = (
            "You are the ChessBud Director. Generate an actionable opponent scouting "
            f"matchup summary and game plan against player '{scouted_username}':\n"
            f"- Preferred White Repertoire: {top_white}\n"
            f"- Preferred Black Repertoire: {top_black}\n"
            f"- Detected Weaknesses: {weakness_titles}\n"
            f"- Head to head win rates: Scouted {h2h_scouted}% vs Player {h2h_player}%\n\n"
            "Provide a concise, 2-3 sentence strategic game plan detailing how to exploit "
            "their tendencies."
        )
        response = await client.aio.models.generate_content(
            model="gemini-2.5-flash", contents=[prompt]
        )
        text = str(response.text).strip() if response.text else ""
        if text:
            return text
    except Exception:
        pass

    return _fallback


class ScoutingService:
    async def fetch_scouted_games(
        self,
        username: str,
        platform: ScoutingPlatform,
    ) -> list[ParsedGameData]:
        if platform == ScoutingPlatform.chessdotcom:
            client = ChessDotComClient()
            return await client.fetch_games(username)
        elif platform == ScoutingPlatform.lichess:
            client = LichessClient()
            return await client.fetch_games(username)
        return []

    def get_cached_report(
        self,
        session: Session,
        username: str,
        platform: ScoutingPlatform,
    ) -> ScoutingReport | None:
        now = datetime.now(UTC)
        stmt = select(ScoutingReport).where(
            ScoutingReport.scouted_username == username.strip(),
            ScoutingReport.scouted_platform == str(platform),
            ScoutingReport.expires_at > now,
        )
        return session.exec(stmt).first()


scouting_service = ScoutingService()
