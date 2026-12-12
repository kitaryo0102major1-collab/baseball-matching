// 成績を公開しているチーム（teams.stats_public = true）の公開ページ（/teams/[id]/games・stats・players）の読み込み（サーバー専用）。
// 匿名クライアントで読むので、ログインしていてもいなくても同じ内容になる。非公開のチームは RLS で何も返らない。
// 選手は player_profiles ビュー（本名 real_name を含まない）から読む
import { cache } from 'react'
import { supabase } from './supabase'
import { DEFAULT_INNINGS, DEFAULT_QUALIFY_IP_RATE, DEFAULT_QUALIFY_PA_RATE, gameResult, gameScore, seasonYear } from './games'
import { todayJST } from './dates'
import { loadTeamStatsGames } from './teamStatsData'
import type { PitchingDecisionRow, PitchingSummaryRow } from './gameRecords'
import { toLineupRow, type LineupRow } from './lineup'
import type { PlateAppearance, RunnerEvent } from './scoring/types'
import type { StatsGame } from './stats'
import type { Game, PlayerProfile, TeamProfile } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const isUuid = (id: string) => UUID.test(id)

// 公開ページのパス
export const publicTeamPaths = (teamId: string) => ({
  team: `/teams/${teamId}`,
  games: `/teams/${teamId}/games`,
  game: (gameId: string) => `/teams/${teamId}/games/${gameId}`,
  stats: `/teams/${teamId}/stats`,
  playersBase: `/teams/${teamId}/players`,
  player: (playerId: string) => `/teams/${teamId}/players/${playerId}`,
})

// 成績を公開しているチームだけ返す（非公開・存在しないチームは null → 呼び出し側で 404）
export const getPublicTeam = cache(async (teamId: string): Promise<TeamProfile | null> => {
  if (!isUuid(teamId)) return null
  const { data } = await supabase.from('team_profiles').select('*').eq('id', teamId).eq('stats_public', true).maybeSingle()
  return (data as TeamProfile | null) ?? null
})

// 本名を含まない列だけ（player_profiles にはそもそも real_name がない）
const PLAYER_PROFILE_COLUMNS = 'id, team_id, display_name, number, throws, bats, positions, is_helper, active, created_at'

export const getPublicPlayers = cache(async (teamId: string): Promise<PlayerProfile[]> => {
  const { data, error } = await supabase.from('player_profiles').select(PLAYER_PROFILE_COLUMNS).eq('team_id', teamId)
  if (error) throw error
  return (data ?? []) as PlayerProfile[]
})

// 出場の行から、ゲストのときに入力した名前（取り込んだ試合に残っていることがある）を外す。公開ページの選手名は名簿の表示名だけ
export const withoutGuestName = (row: LineupRow): LineupRow => ({ ...row, guest_name: null })

// 確定した試合（成績の集計の形）。同じリクエストの中では1回だけ読む
export const getPublicStatsGames = cache(async (teamId: string): Promise<StatsGame[]> =>
  (await loadTeamStatsGames(supabase, teamId)).map((g) => ({ ...g, lineups: g.lineups.map(withoutGuestName) }))
)

// チームの成績の設定（team_profiles の値。古いデータで空なら初期値）
export function statsSettings(team: TeamProfile) {
  const startMonth = team.season_start_month ?? 1
  return {
    startMonth,
    currentSeason: seasonYear(todayJST(), startMonth),
    inningsPerGame: team.innings_per_game ?? DEFAULT_INNINGS,
    qualifyPaRate: Number(team.qualify_pa_rate ?? DEFAULT_QUALIFY_PA_RATE),
    qualifyIpRate: Number(team.qualify_ip_rate ?? DEFAULT_QUALIFY_IP_RATE),
  }
}

// 試合一覧・チームページの1行分（得点と勝敗）
export function gameSummary(sg: StatsGame) {
  const score = gameScore(sg.game, sg.events.filter((e) => e.to_base === 'H'))
  return {
    id: sg.game.id,
    date: sg.game.game_date,
    opponent: sg.game.opponent_name ?? '',
    gameType: sg.game.game_type,
    tournament: sg.game.tournament_name,
    endReason: sg.game.end_reason,
    score,
    result: gameResult(sg.game, score),
  }
}

export type GameSummary = ReturnType<typeof gameSummary>

export const RESULT_LABELS = { 勝: '勝ち', 敗: '負け', 分: '引き分け' } as const

// 公開チームの確定した試合を1件、記録ごと読む（入力中の試合・ほかのチームの試合・非公開のチームは null → 404）。
// 試合ページと OGP 画像で共通。games.memo（チームのメモ）は公開ページに出さない
export const getPublicGame = cache(async (teamId: string, gameId: string) => {
  if (!isUuid(gameId)) return null
  const team = await getPublicTeam(teamId)
  if (!team) return null
  const { data } = await supabase.from('games').select('*').eq('id', gameId).eq('team_id', team.id).eq('status', '確定').maybeSingle()
  if (!data) return null
  const game = { ...(data as Game), memo: null }

  const [{ data: lineups }, { data: pas }, { data: events }, { data: summaries }, { data: decisions }] = await Promise.all([
    supabase.from('game_lineups').select('*').eq('game_id', game.id).order('created_at', { ascending: true }),
    supabase.from('plate_appearances').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('runner_events').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('pitching_summaries').select('*').eq('game_id', game.id).order('order_no', { ascending: true }),
    supabase.from('pitching_decisions').select('*').eq('game_id', game.id),
  ])
  const runnerEvents = (events ?? []) as RunnerEvent[]
  const score = gameScore(game, runnerEvents.filter((e) => e.to_base === 'H'))
  return {
    team,
    game,
    score,
    result: gameResult(game, score),
    rows: (lineups ?? []).map(toLineupRow).map(withoutGuestName),
    pas: (pas ?? []) as PlateAppearance[],
    events: runnerEvents,
    summaries: (summaries ?? []) as PitchingSummaryRow[],
    decisions: (decisions ?? []) as PitchingDecisionRow[],
  }
})

// 公開ページの OGP 画像の URL。v は内容が変わったときに SNS のキャッシュを使わせないため
export const publicOgPaths = (teamId: string) => ({
  team: (v: string) => `/og/teams/${teamId}?v=${encodeURIComponent(v)}`,
  stats: (v: string) => `/og/teams/${teamId}/stats?v=${encodeURIComponent(v)}`,
  game: (gameId: string, v: string) => `/og/teams/${teamId}/games/${gameId}?v=${encodeURIComponent(v)}`,
})
