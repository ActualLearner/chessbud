from backend.feature_flags.flags import (
    advanced_data_source_selector_enabled,
    data_export_enabled,
    full_insights_enabled,
    hint_tier_4_enabled,
    mid_game_prompting_enabled,
    opponent_scouting_enabled,
)


def test_mid_game_prompting_feature_flag_returns_true_by_default() -> None:
    assert mid_game_prompting_enabled() is True


def test_hint_tier_4_feature_flag_returns_true_by_default() -> None:
    assert hint_tier_4_enabled() is True


def test_opponent_scouting_feature_flag_returns_true_by_default() -> None:
    assert opponent_scouting_enabled() is True


def test_data_export_feature_flag_returns_true_by_default() -> None:
    assert data_export_enabled() is True


def test_full_insights_feature_flag_returns_true_by_default() -> None:
    assert full_insights_enabled() is True


def test_advanced_data_source_selector_feature_flag_returns_true_by_default() -> None:
    assert advanced_data_source_selector_enabled() is True


def test_all_six_monetization_candidate_flags_default_to_enabled() -> None:
    flags = [
        mid_game_prompting_enabled(),
        hint_tier_4_enabled(),
        opponent_scouting_enabled(),
        data_export_enabled(),
        full_insights_enabled(),
        advanced_data_source_selector_enabled(),
    ]
    assert len(flags) == 6
    assert all(flag is True for flag in flags)
