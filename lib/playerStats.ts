// 選手の個人ページ（/mypage/stats/players/[id]）の集計。純粋な関数
//
// - 成績の数字は lib/stats.ts の computeStats() で出し、その選手の行を取り出す（成績の画面と数字が一致する）
// - 試合ごとの記録の打席の表記はスコアページと同じ plateNotation()
// - 打球方向の分布図は、打球方向の座標（direction_x・direction_y）を記録した打席だけ
import { seasonYear } from './games'
import { plateNotation } from './scoring/notation'
import { computePitchingLines } from './scoring/pitching'
import type { PaResult } from './scoring/types'
import { computeStats, filterGames, type BattingStats, type PitchingStats, type StatsGame } from './stats'

// null は通算
export type PlayerSeason = number | null

export interface PlayerStatsOptions {
  seasonStartMonth: number
  inningsPerGame: number
}

// 指定した期間の確定した試合
function gamesIn(games: StatsGame[], season: PlayerSeason, startMonth: number) {
  return filterGames(games, { season, seasonStartMonth: startMonth, gameType: null, tournament: null })
}

// この選手が出場した試合か（出場の行が1つでもある）
function playedIn(sg: StatsGame, playerId: string) {
  return sg.lineups.some((r) => r.player_id === playerId)
}

// 期間の成績（成績の画面の、同じ期間・全試合の行と同じ数字）
export function playerStats(games: StatsGame[], playerId: string, season: PlayerSeason, o: PlayerStatsOptions) {
  // 集計はその選手が出た試合だけで足りる（ほかの試合はこの選手の数字に影響しない）
  const target = gamesIn(games, season, o.seasonStartMonth).filter((g) => playedIn(g, playerId))
  const stats = computeStats(target, o.inningsPerGame)
  return {
    batting: stats.batting.find((b) => b.playerId === playerId) ?? null,
    pitching: stats.pitching.find((p) => p.playerId === playerId) ?? null,
  }
}

// 打撃のカードを出すか（打席に立ったか、守備だけでも出場していて投手の記録がない）
export function hasBattingRecord(b: BattingStats | null, p: PitchingStats | null): b is BattingStats {
  if (!b) return false
  return b.pa > 0 || (!p && b.g > 0)
}

// その選手が出場した年度（新しい順）
export function playerSeasons(games: StatsGame[], playerId: string, startMonth: number): number[] {
  const years = games.filter((g) => g.game.status === '確定' && playedIn(g, playerId)).map((g) => seasonYear(g.game.game_date, startMonth))
  return [...new Set(years)].sort((a, b) => b - a)
}

export interface SeasonRow<T> {
  // null は通算の行
  season: number | null
  stats: T
}

// 年度別の成績（新しい順）と通算の行。記録がない年度は出さない
export function seasonTable(games: StatsGame[], playerId: string, o: PlayerStatsOptions) {
  const batting: SeasonRow<BattingStats>[] = []
  const pitching: SeasonRow<PitchingStats>[] = []
  for (const season of [...playerSeasons(games, playerId, o.seasonStartMonth), null]) {
    const s = playerStats(games, playerId, season, o)
    if (s.batting && s.batting.pa > 0) batting.push({ season, stats: s.batting })
    if (s.pitching) pitching.push({ season, stats: s.pitching })
  }
  // 年度が1つだけでも通算の行は残す（年度と同じ数字になる）
  return { batting, pitching }
}

export interface GamePitchingLine {
  outs: number
  bf: number
  h: number
  hr: number
  r: number
  er: number
  so: number
  bb: number
  hbp: number
  decisions: ('W' | 'L' | 'S' | 'H')[]
}

export interface GameLog {
  gameId: string
  date: string
  opponent: string
  gameType: StatsGame['game']['game_type']
  tournament: string | null
  // 打席の結果（打席順）。スコアページと同じ表記
  plates: { id: string; label: string; result: PaResult }[]
  // 投手として投げていなければ null
  pitching: GamePitchingLine | null
}

// 確定した試合ごとの記録（新しい順）。出場した試合だけ
export function gameLogs(games: StatsGame[], playerId: string, season: PlayerSeason, startMonth: number): GameLog[] {
  const logs: GameLog[] = []
  for (const sg of gamesIn(games, season, startMonth)) {
    const mine = new Set(sg.lineups.filter((r) => r.player_id === playerId).map((r) => r.id))
    if (mine.size === 0) continue
    const plates = sg.pas
      .filter((p) => p.is_offense && p.batter_lineup_id && mine.has(p.batter_lineup_id))
      .sort((a, b) => a.seq - b.seq)
      .map((p) => ({ id: p.id, label: plateNotation(p), result: p.result }))

    const lines =
      sg.game.defense_mode === 'detailed'
        ? computePitchingLines(sg.pas, sg.events)
        : sg.summaries.map((s) => ({ lineupId: s.lineup_id, ...s }))
    const myLines = lines.filter((l) => mine.has(l.lineupId))
    const decisions = sg.decisions.filter((d) => mine.has(d.lineup_id)).map((d) => d.decision)
    let pitching: GamePitchingLine | null = null
    if (myLines.length > 0 || decisions.length > 0) {
      pitching = { outs: 0, bf: 0, h: 0, hr: 0, r: 0, er: 0, so: 0, bb: 0, hbp: 0, decisions }
      for (const l of myLines) {
        for (const k of ['outs', 'bf', 'h', 'hr', 'r', 'er', 'so', 'bb', 'hbp'] as const) pitching[k] += l[k]
      }
    }
    logs.push({
      gameId: sg.game.id,
      date: sg.game.game_date,
      opponent: sg.game.opponent_name ?? '',
      gameType: sg.game.game_type,
      tournament: sg.game.tournament_name,
      plates,
      pitching,
    })
  }
  // 新しい順（同じ日は元の並びの逆）
  return logs.map((l, i) => ({ l, i })).sort((a, b) => b.l.date.localeCompare(a.l.date) || b.i - a.i).map(({ l }) => l)
}

// ---- 打球方向の分布図 ----

export type SprayKind = 'hit' | 'out' | 'error'
export type SprayBatted = 'ground' | 'air' | null
export type SpraySide = 'left' | 'center' | 'right'
export type SprayFilter = 'all' | 'hit' | 'ground' | 'air'

export interface SprayPoint {
  id: string
  // グラウンド図の座標（0〜1。打席入力のグラウンド図と同じ。本塁は (0.5, 0.97) 付近）
  x: number
  y: number
  kind: SprayKind
  // 打球の種類。安打・失策出塁は記録しないので null
  batted: SprayBatted
  side: SpraySide
  label: string
}

const HIT_RESULTS: PaResult[] = ['単打', '二塁打', '三塁打', '本塁打']
const GROUND_RESULTS: PaResult[] = ['ゴロ', '併殺', '三重殺', '犠打', '野選']
const AIR_RESULTS: PaResult[] = ['フライ', 'ライナー', 'ファウルフライ', '犠飛']

// 本塁の位置（打席入力のグラウンド図 viewBox 0〜100 の (50, 97)）
export const HOME_PLATE = { x: 0.5, y: 0.97 }

// 左・中・右: 打球方向の守備位置で分ける（左＝三・遊・左、中＝投・捕・中、右＝一・二・右。
// 打撃の表の「遊ゴ」「右安」と同じ見方）。位置がないときは本塁から見た角度でフェアゾーンを3等分する
const SIDE_OF_POSITION: Record<number, SpraySide> = { 1: 'center', 2: 'center', 3: 'right', 4: 'right', 5: 'left', 6: 'left', 7: 'left', 8: 'center', 9: 'right' }

export function spraySide(x: number, y: number, pos?: number | null): SpraySide {
  if (pos && SIDE_OF_POSITION[pos]) return SIDE_OF_POSITION[pos]
  const deg = (Math.atan2(x - HOME_PLATE.x, HOME_PLATE.y - y) * 180) / Math.PI
  if (deg < -15) return 'left'
  if (deg > 15) return 'right'
  return 'center'
}

export function sprayKind(result: PaResult): SprayKind {
  if (HIT_RESULTS.includes(result)) return 'hit'
  if (result === '失策出塁') return 'error'
  return 'out'
}

export function sprayBatted(result: PaResult): SprayBatted {
  if (GROUND_RESULTS.includes(result)) return 'ground'
  if (AIR_RESULTS.includes(result)) return 'air'
  return null
}

// 期間の確定した試合で、この選手の打球方向の座標を記録した打席
export function sprayPoints(games: StatsGame[], playerId: string, season: PlayerSeason, startMonth: number): SprayPoint[] {
  const points: SprayPoint[] = []
  for (const sg of gamesIn(games, season, startMonth)) {
    const mine = new Set(sg.lineups.filter((r) => r.player_id === playerId).map((r) => r.id))
    if (mine.size === 0) continue
    for (const p of sg.pas) {
      if (!p.is_offense || !p.batter_lineup_id || !mine.has(p.batter_lineup_id)) continue
      if (p.direction_x === null || p.direction_y === null || p.direction_x === undefined || p.direction_y === undefined) continue
      const x = Number(p.direction_x)
      const y = Number(p.direction_y)
      points.push({ id: p.id, x, y, kind: sprayKind(p.result), batted: sprayBatted(p.result), side: spraySide(x, y, p.direction_pos), label: plateNotation(p) })
    }
  }
  return points
}

export function filterSpray(points: SprayPoint[], f: SprayFilter): SprayPoint[] {
  if (f === 'all') return points
  if (f === 'hit') return points.filter((p) => p.kind === 'hit')
  return points.filter((p) => p.batted === f)
}

// 方向別の数と割合（0〜1。打球がなければ null）
export function sprayShares(points: SprayPoint[]): Record<SpraySide, { n: number; share: number | null }> {
  const total = points.length
  const of = (side: SpraySide) => {
    const n = points.filter((p) => p.side === side).length
    return { n, share: total > 0 ? n / total : null }
  }
  return { left: of('left'), center: of('center'), right: of('right') }
}

// 割合の表示「42%」（合計が100%にならないことがある）
export function formatShare(share: number | null): string {
  return share === null ? '-' : `${Math.round(share * 100)}%`
}
