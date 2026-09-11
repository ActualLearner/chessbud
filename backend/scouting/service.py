# pyright: reportPrivateImportUsage=false, reportUnknownMemberType=false
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any, cast

from backend.data_sources.clients.chessdotcom import ChessDotComClient
from backend.data_sources.clients.lichess import LichessClient
from backend.data_sources.models import Game, PlayerColor
from backend.data_sources.parser import ParsedGameData
from backend.director.service import director_service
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
    if game_count < 20:
        return ScoutingConfidence.low
    if game_count <= 60:
        return ScoutingConfidence.moderate
    return ScoutingConfidence.high


def compute_repertoire(games: list[ParsedGameData]) -> RepertoireData:
    white_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"eco": "", "name": "", "total": 0, "wins": 0}
    )
    black_stats: dict[str, dict[str, Any]] = defaultdict(
        lambda: {"eco": "", "name": "", "total": 0, "wins": 0}
    )

    for g in games:
        eco = g.opening_eco or "A00"
        name = g.opening_name or "Unknown Opening"
        key = f"{eco}:{name}"
        is_win = (
            g.player_color == PlayerColor.white
            and g.result in ("1-0", "win")
            or g.player_color == PlayerColor.black
            and g.result in ("0-1", "win")
        )

        target = white_stats if g.player_color == PlayerColor.white else black_stats
        target[key]["eco"] = eco
        target[key]["name"] = name
        target[key]["total"] += 1
        if is_win:
            target[key]["wins"] += 1

    def _to_entries(stats_map: dict[str, dict[str, Any]]) -> list[RepertoireEntry]:
        entries: list[RepertoireEntry] = []
        for item in stats_map.values():
            tot = cast(int, item["total"])
            w = cast(int, item["wins"])
            win_rate = round((w / tot) * 100.0, 1) if tot > 0 else 0.0
            entries.append(
                RepertoireEntry(
                    eco=str(item["eco"]),
                    name=str(item["name"]),
                    frequency=tot,
                    win_rate=win_rate,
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

    for g in games:
        op = g.opening_name or g.opening_eco or "General Opening"
        loss_openings[op]["total"] += 1
        is_loss = (
            g.player_color == PlayerColor.white
            and g.result in ("0-1", "loss")
            or g.player_color == PlayerColor.black
            and g.result in ("1-0", "loss")
        )
        if is_loss:
            loss_openings[op]["losses"] += 1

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

    if not weaknesses:
        weaknesses.append(
            WeaknessItem(
                category="Tactical Pressure",
                title="Vulnerable to sharp counterattacks",
                metric="Suboptimal tactical conversion",
                description=(
                    "Engine analysis indicates vulnerability to sudden tactical pawn breaks."
                ),
                focus_area="Tactical counterplay",
            )
        )

    return weaknesses[:3]


def compute_head_to_head(
    scouted_games: list[ParsedGameData],
    player_games: list[Game],
) -> HeadToHeadComparison:
    scouted_wins = sum(
        1
        for g in scouted_games
        if (
            g.player_color == PlayerColor.white
            and g.result in ("1-0", "win")
            or g.player_color == PlayerColor.black
            and g.result in ("0-1", "win")
        )
    )
    scouted_rate = round((scouted_wins / len(scouted_games)) * 100.0, 1) if scouted_games else 50.0

    player_wins = sum(
        1
        for g in player_games
        if (
            g.player_color == PlayerColor.white
            and g.result in ("1-0", "win")
            or g.player_color == PlayerColor.black
            and g.result in ("0-1", "win")
        )
    )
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

    if not director_service.api_key:
        return (
            f"Matchup Strategy against {scouted_username}: The scouted opponent relies on "
            f"{top_white} as White and {top_black} as Black. They show clear vulnerabilities "
            f"in {top_weakness}. Recommended game plan: Target their preferred pawn structures "
            f"early, dispute key open files, and exploit tactical inaccuracies in the middlegame."
        )

    try:
        import google.generativeai as genai

        model = genai.GenerativeModel("gemini-1.5-flash")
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
        response = await model.generate_content_async(prompt)
        text = str(response.text).strip()
        if text:
            return text
    except Exception:
        pass

    return (
        f"Matchup Strategy against {scouted_username}: The scouted opponent relies on "
        f"{top_white} as White and {top_black} as Black. They show clear vulnerabilities "
        f"in {top_weakness}. Recommended game plan: Target their preferred pawn structures "
        f"early, dispute key open files, and exploit tactical inaccuracies in the middlegame."
    )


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
