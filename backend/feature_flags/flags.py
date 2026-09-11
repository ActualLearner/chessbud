"""
Feature flag module for ChessBud.

All monetization-candidate features default to enabled (True) in V1.
This is the single place to add entitlement checks when monetization is introduced.
To gate a feature, change its flag function to check the player's subscription tier.
"""


def mid_game_prompting_enabled() -> bool:
    """Mid-game natural language prompting during Sparring Sessions."""
    return True


def hint_tier_4_enabled() -> bool:
    """Hint 4: best move + full justification."""
    return True


def opponent_scouting_enabled() -> bool:
    """Opponent Scouting — unlimited scans."""
    return True


def data_export_enabled() -> bool:
    """PGN export of all stored games."""
    return True


def full_insights_enabled() -> bool:
    """Full Insights breakdown (vs. summary-only for free tier in future)."""
    return True


def advanced_data_source_selector_enabled() -> bool:
    """Granular Data Source selector in Insights settings."""
    return True
