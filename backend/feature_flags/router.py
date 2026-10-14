from backend.feature_flags.flags import (
    advanced_data_source_selector_enabled,
    data_export_enabled,
    full_insights_enabled,
    hint_tier_4_enabled,
    mid_game_prompting_enabled,
    opponent_scouting_enabled,
)
from fastapi import APIRouter
from sqlmodel import SQLModel

router = APIRouter(prefix="/api/features", tags=["features"])


class FeatureFlagsResponse(SQLModel):
    mid_game_prompting: bool
    hint_tier_4: bool
    opponent_scouting: bool
    data_export: bool
    full_insights: bool
    advanced_data_source_selector: bool


@router.get("", response_model=FeatureFlagsResponse)
def get_feature_flags() -> FeatureFlagsResponse:
    return FeatureFlagsResponse(
        mid_game_prompting=mid_game_prompting_enabled(),
        hint_tier_4=hint_tier_4_enabled(),
        opponent_scouting=opponent_scouting_enabled(),
        data_export=data_export_enabled(),
        full_insights=full_insights_enabled(),
        advanced_data_source_selector=advanced_data_source_selector_enabled(),
    )
