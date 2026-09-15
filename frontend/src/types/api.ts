export type ConfidenceLevel = 'Low' | 'Moderate' | 'High';

export interface PlayerPublic {
  id: string;
  email: string;
  created_at: string;
  onboarding_dismissed: boolean;
}

export interface AuthResponse {
  access_token: string;
  player: PlayerPublic;
}

export type DataSourceType = 'chessdotcom' | 'lichess' | 'chessbud';

export interface DataSourcePublic {
  id: string;
  player_id: string;
  type: DataSourceType;
  username: string;
  last_synced_at: string | null;
}

export interface ProfileResponse {
  player: PlayerPublic;
  data_sources: DataSourcePublic[];
}

export interface InsightItem {
  id: string;
  category: string;
  title: string;
  description: string;
  metric: string;
  focus_area: string;
}

export interface InsightsResponse {
  confidence_score: ConfidenceLevel;
  total_games: intNumber;
  strengths: InsightItem[];
  weaknesses: InsightItem[];
  suggestions: string[];
}

type intNumber = number;

export type SparringMode =
  | 'freeform'
  | 'opening_drill'
  | 'weakness_targeting'
  | 'strength_testing'
  | 'opponent_informed';

export type PlayerColor = 'white' | 'black';

export interface OpeningDrillInfo {
  eco: string;
  name: string;
  pgn: string;
}

export interface CreateSparringSessionRequest {
  mode: SparringMode;
  relative_difficulty?: number;
  pre_game_prompt?: string | null;
  mid_game_prompting_enabled?: boolean;
  player_color?: PlayerColor;
  focus_area?: string | null;
  opening?: OpeningDrillInfo | null;
  scouting_report_id?: string | null;
  opponent_submode?: 'against_weaknesses' | 'against_strengths' | null;
}

export interface CreateSparringSessionResponse {
  session_id: string;
  director_bias?: Record<string, unknown> | null;
}

export interface SparringSession {
  id: string;
  player_id: string;
  mode: SparringMode;
  focus_area?: string | null;
  relative_difficulty: number;
  pre_game_prompt?: string | null;
  mid_game_prompting_enabled: boolean;
  player_color: PlayerColor;
  scouting_report_id?: string | null;
  opponent_submode?: string | null;
  scouted_username?: string | null;
  pgn?: string | null;
  result?: string | null;
  opening_eco?: string | null;
  opening_name?: string | null;
  opening_pgn?: string | null;
  director_bias?: string | null;
  created_at: string;
  ended_at?: string | null;
}

export type ScoutingPlatform = 'chessdotcom' | 'lichess';

export interface RepertoireEntry {
  eco: string;
  name: string;
  frequency: number;
  win_rate: number;
  moves: string[];
}

export interface WeaknessItem {
  category: string;
  title: string;
  metric: string;
  description: string;
  focus_area: string;
}

export interface HeadToHeadComparison {
  scouted_win_rate: number;
  player_win_rate: number;
  opening_overlap: string[];
  summary: string;
}

export interface ScoutingReportDetail {
  scouted_username: string;
  scouted_platform: string;
  total_games: number;
  scouted_elo: number;
  repertoire: {
    white: RepertoireEntry[];
    black: RepertoireEntry[];
  };
  weaknesses: WeaknessItem[];
  head_to_head: HeadToHeadComparison;
  matchup_summary: string;
}

export interface ScoutingReportResponse {
  report_id: string;
  confidence_score: string;
  report: ScoutingReportDetail;
}

// WebSocket protocol types for sparring
export interface WsInitMessage {
  type: 'init';
  fen: string;
  turn: 'white' | 'black';
  director_bias?: Record<string, unknown>;
  scouted_username?: string | null;
  mode?: SparringMode;
}

export interface WsMoveMessage {
  type: 'move';
  san: string;
  fen: string;
}

export interface WsGameOverMessage {
  type: 'game_over';
  result: string;
  reason: string;
}

export interface WsPromptAckMessage {
  type: 'prompt_acknowledged';
  text: string;
}

export interface WsHintMessage {
  type: 'hint';
  tier: 1 | 2 | 3 | 4;
  text: string;
  move?: string;
  justification?: string;
}

export interface WsHintUnavailableMessage {
  type: 'hint_unavailable';
  reason: 'already_at_max' | 'previous_tier_required';
}

export interface WsErrorMessage {
  type: 'error';
  message: string;
}

export type WsServerMessage =
  | WsInitMessage
  | WsMoveMessage
  | WsGameOverMessage
  | WsPromptAckMessage
  | WsHintMessage
  | WsHintUnavailableMessage
  | WsErrorMessage;
