export type FieldStatus = 'ok' | 'ng'
export type Level = 'A+' | 'A' | 'B' | 'C'
export type PostStatus = '募集中' | '決定済み' | '募集終了'
export type PostType = 'match' | 'helper' | 'member'

export const POST_TYPE_LABELS: Record<PostType, string> = {
  match: '対戦相手',
  helper: '助っ人',
  member: 'メンバー',
}

export const POSITIONS = ['投手', '捕手', '内野手', '外野手', 'どこでも'] as const
export const EXPERIENCES = ['経験者のみ', '未経験OK', '問わない'] as const
export const TRAVEL_RANGES = ['市内のみ', '30分圏内', '1時間圏内', '県内どこでも'] as const

export type Position = (typeof POSITIONS)[number]
export type Experience = (typeof EXPERIENCES)[number]
export type TravelRange = (typeof TRAVEL_RANGES)[number]

export interface MatchPost {
  id: string
  title: string
  post_type: PostType
  field_status: FieldStatus | null
  venue_name: string | null
  area_detail: string | null
  prefecture: string | null
  level: Level
  status: PostStatus
  game_date: string | null
  positions: Position[] | null
  headcount: string | null
  experience: Experience | null
  fee: string | null
  opponent_name: string | null
  age_condition: string | null
  activity_note: string | null
  trial_ok: boolean | null
  renewed_at: string
  source_post_id: string | null
  start_time: string | null
  end_time: string | null
  description: string | null
  sns_x: string | null
  sns_instagram: string | null
  team_id: string | null
  created_by: string | null
  created_at: string
  city: string | null
  travel_range: TravelRange | null
}

export interface PostContacts {
  contact_email: string | null
  contact_phone: string | null
  contact_other: string | null
}

export interface PostTeamBadge {
  id: string
  name: string
  logo_url: string | null
}

export type MatchPostWithTeam = MatchPost & { team: PostTeamBadge | null }

export const ACTIVITY_DAYS = ['月', '火', '水', '木', '金', '土', '日', '祝'] as const
export const ACTIVITY_TIMES = ['午前', '午後', '夕方以降', '不定'] as const
export const AGE_RANGES = ['10代', '20代', '30代', '40代', '50代以上', '幅広い'] as const

export type ActivityDay = (typeof ACTIVITY_DAYS)[number]
export type ActivityTime = (typeof ACTIVITY_TIMES)[number]
export type AgeRange = (typeof AGE_RANGES)[number]

export interface TeamProfile {
  id: string
  name: string
  logo_url: string | null
  description: string | null
  prefecture: string
  area_detail: string | null
  level: Level
  activity_days: ActivityDay[]
  activity_times: ActivityTime[]
  home_ground: string | null
  member_count: number | null
  age_range: AgeRange | null
  founded_year: number | null
  league: string | null
  sns_x: string | null
  sns_instagram: string | null
  contact_email: string | null
  contact_phone: string | null
  contact_other: string | null
  created_at: string
  updated_at: string
  city: string | null
  travel_range: TravelRange | null
  // 成績の設定（スコア機能）。古い取得箇所では列を選んでいないことがあるので任意
  stats_public?: boolean
  innings_per_game?: number
  qualify_pa_rate?: number
  qualify_ip_rate?: number
  season_start_month?: number
  // 少年野球の区分（team_profiles にもある）
  team_category?: TeamCategory
}

export interface Team extends TeamProfile {
  created_by: string | null
  contact_public: boolean
  // 球数の上限（null なら警告なし）。低学年は4年生以下（players.grade <= 4）。管理者だけが読める
  pitch_limit_day?: number | null
  pitch_limit_week?: number | null
  pitch_limit_day_lower?: number | null
  pitch_limit_week_lower?: number | null
  // 上限の何球前から警告するか
  pitch_warn_margin?: number
}

// チームの区分（少年野球対応）
export type TeamCategory = '一般' | '学童' | '中学' | 'その他'

export type TeamInput = Omit<Team, 'id' | 'created_by' | 'created_at' | 'updated_at'>

export type TeamSummary = Pick<Team, 'id' | 'name' | 'logo_url'>

export interface TeamMember {
  team_id: string
  user_id: string
  display_name: string | null
  avatar_url: string | null
  created_at: string
}

export interface TeamInvite {
  id: string
  team_id: string
  token: string
  created_by: string | null
  expires_at: string
  revoked_at: string | null
  created_at: string
}

export interface Chat {
  id: string
  post_id: string
  team_name: string
  message: string
  team_id: string | null
  created_at: string
}

export interface ChatInsert {
  post_id: string
  team_name: string
  message: string
  team_id?: string | null
}

// 募集フォームで自動入力に使う、管理中チームの情報（本人は RLS で全項目を読める）
export type MyTeamForPost = Pick<
  Team,
  | 'id'
  | 'name'
  | 'logo_url'
  | 'prefecture'
  | 'area_detail'
  | 'level'
  | 'contact_email'
  | 'contact_phone'
  | 'contact_other'
  | 'sns_x'
  | 'sns_instagram'
  | 'city'
  | 'travel_range'
>

export interface MatchPostInsert {
  title: string
  post_type?: PostType
  field_status?: FieldStatus | null
  venue_name?: string | null
  area_detail?: string | null
  prefecture: string
  level: Level
  game_date?: string | null
  positions?: Position[]
  headcount?: string | null
  experience?: Experience
  fee?: string | null
  opponent_name?: string | null
  age_condition?: string | null
  activity_note?: string | null
  trial_ok?: boolean | null
  renewed_at?: string
  source_post_id?: string | null
  start_time?: string | null
  end_time?: string | null
  description?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  contact_other?: string | null
  sns_x?: string | null
  sns_instagram?: string | null
  team_id?: string | null
  created_by?: string | null
  city?: string | null
  travel_range?: TravelRange | null
  // ゲスト募集を投稿した端末（lib/visitor.ts）。書き込みだけで、API からは読めない
  creator_visitor_id?: string | null
}

// 選手名簿（players）。real_name は管理者だけが読める
export type Throws = 'R' | 'L'
export type Bats = 'R' | 'L' | 'S'
// 守備位置は '1'（投）〜'9'（右）
export type FieldPosition = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

export interface Player {
  id: string
  team_id: string
  real_name: string | null
  display_name: string
  number: string | null
  throws: Throws | null
  bats: Bats | null
  positions: FieldPosition[]
  is_helper: boolean
  active: boolean
  created_at: string
  updated_at: string
  // 学年（任意）。1〜6 が小学1〜6年、7〜9 が中1〜中3
  grade?: number | null
}

// 選手の公開情報（player_profiles ビュー）。本名（real_name）・学年を含まない
export type PlayerProfile = Omit<Player, 'real_name' | 'updated_at' | 'grade'>

export type PlayerInput = Pick<Player, 'real_name' | 'display_name' | 'number' | 'throws' | 'bats' | 'positions' | 'is_helper' | 'active' | 'grade'>

// 試合（games）。team_id が null ならゲストの試合
export type GameType = '練習試合' | '公式戦'
export type DefenseMode = 'summary' | 'detailed'
export type GameStatus = '入力中' | '確定'
export type EndReason = '通常' | '時間切れ' | 'コールド' | '没収'
// 球数の数え方（数えない／1球ずつ／打席ごと）
export type PitchCountMode = 'none' | 'per_pitch' | 'per_pa'

export interface Game {
  id: string
  team_id: string | null
  guest_team_name: string | null
  game_date: string
  game_type: GameType
  tournament_name: string | null
  opponent_name: string
  opponent_team_id: string | null
  source_post_id: string | null
  venue: string | null
  batting_first: boolean
  scheduled_innings: number
  end_reason: EndReason
  forfeit_result: '勝ち' | '負け' | null
  defense_mode: DefenseMode
  lineup_size: number
  use_dh: boolean
  opponent_innings: number[]
  // 相手の打順の名前（打順番号 = 位置 + 1、名前は任意）。守備を「相手も1打席ずつ」で記録する試合で使う
  opponent_lineup: string[]
  status: GameStatus
  // 球数の数え方と、ゲストの試合の1日の球数の上限（null なら警告なし。チームの試合は常に null）
  pitch_count_mode?: PitchCountMode
  guest_pitch_limit?: number | null
  created_at: string
  updated_at: string
}

// 試合情報のフォームで入力する項目（終わり方・状態は確定時に決める）
export type GameInfoInput = Pick<
  Game,
  | 'game_date'
  | 'guest_team_name'
  | 'opponent_name'
  | 'venue'
  | 'game_type'
  | 'tournament_name'
  | 'batting_first'
  | 'scheduled_innings'
  | 'defense_mode'
  | 'lineup_size'
  | 'use_dh'
> & {
  pitch_count_mode: PitchCountMode
  // ゲストの試合だけ（チームの試合は null）
  guest_pitch_limit: number | null
}
