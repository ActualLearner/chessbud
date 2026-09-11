from backend.data_sources.models import DataSourcePublic, DataSourceType
from backend.players.models import PlayerPublic
from pydantic import BaseModel


class ConnectSourceRequest(BaseModel):
    type: DataSourceType
    username: str


class ConnectSourceResponse(BaseModel):
    data_source: DataSourcePublic
    status: str = "importing"


class ProfileResponse(BaseModel):
    player: PlayerPublic
    data_sources: list[DataSourcePublic]
