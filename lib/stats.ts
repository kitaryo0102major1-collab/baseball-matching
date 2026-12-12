// チームの基本成績（打撃・投手・チーム）。確定した試合だけを集計する純粋な関数
//
// - 選手は game_lineups.player_id で名簿の選手にまとめる（同じ選手の出場の行が複数あっても合算）
// - 投手成績は、守備の記録方式が「投手ごとの合計」の試合は pitching_summaries、
//   「相手も1打席ずつ」の試合は打席の記録から計算した値（lib/scoring/pitching.ts）を使う
// - 計算式は docs/score-spec.md「2. 用語とルール」: 打率＝安打÷打数、防御率＝自責点×N÷投球回（N はチーム設定のイニング数）、
//   勝率＝勝÷(勝＋敗)（引き分けは除く）
// - 得点圏打率・対右／対左投手の打率は1打席ずつの記録（runners_before、opp_pitcher_throws）から出す。
//   打席の記録がない分（取り込んだ過去データ）は含めず、打数0なら null（表示は「-」）
// - 規定打席＝試合数×qualify_pa_rate、規定投球回＝試合数×qualify_ip_rate（試合数は集計した確定試合の数）
import { gameResult, seasonYear } from './games'
import type { LineupRow } from './lineup'
import { errorsByFielder } from './scoring/boxscore'
import { computePitchingLines } from './scoring/pitching'
import { computeScore, type ScoringGame } from './scoring/state'
import type { PaResult, PlateAppearance, RunnerEvent } from './scoring/types'
import type { GameType } from './types'
import {
  battingAverage,
  earnedRunAverage,
  onBasePercentage,
  onBasePlusSlugging,
  sluggingPercentage,
  strikeoutsPerGame,
  walksAndHitsPerInning,
  walksPerGame,
} from './statFormulas'

export { formatEra, formatRate } from './statFormulas'

export interface StatsGame {
  game: {
    id: string
    game_date: string
    game_type: GameType
    tournament_name: string | null
    // 相手チーム名（選手の個人ページの試合ごとの記録で使う）
    opponent_name?: string
    status: '入力中' | '確定'
    batting_first: boolean
    lineup_size: number
    defense_mode: 'summary' | 'detailed'
    opponent_innings: (number | null)[]
    scheduled_innings: number
    end_reason: '通常' | '時間切れ' | 'コールド' | '没収'
    forfeit_result: '勝ち' | '負け' | null
  }
  lineups: LineupRow[]
  pas: PlateAppearance[]
  events: RunnerEvent[]
  summaries: { lineup_id: string; order_no: number; outs: number; bf: number; h: number; r: number; er: number; bb: number; hbp: number; so: number; hr: number }[]
  decisions: { lineup_id: string; decision: 'W' | 'L' | 'S' | 'H' }[]
}

export interface BattingStats {
  playerId: string
  g: number
  pa: number
  ab: number
  h: number
  doubles: number
  triples: number
  hr: number
  tb: number
  rbi: number
  r: number
  so: number
  bb: number
  hbp: number
  sh: number
  sf: number
  sb: number
  cs: number
  gidp: number
  e: number
  // 打数0なら null
  avg: number | null
  // 出塁率（分母0なら null）・長打率（打数0なら null）・OPS（どちらかが null なら null）
  obp: number | null
  slg: number | null
  ops: number | null
  // 得点圏（走者二塁・三塁がいる打席）の打数・安打と打率
  rispAb: number
  rispH: number
  rispAvg: number | null
  // 相手投手が右・左の打席の打数・安打と打率（投手の左右が記録されていない打席は含めない）
  vsRAb: number
  vsRH: number
  vsRAvg: number | null
  vsLAb: number
  vsLH: number
  vsLAvg: number | null
}

export interface PitchingStats {
  playerId: string
  g: number
  gs: number
  w: number
  l: number
  sv: number
  hld: number
  outs: number
  bf: number
  h: number
  hr: number
  r: number
  er: number
  so: number
  bb: number
  hbp: number
  // 投球回0なら null
  era: number | null
  whip: number | null
  // 奪三振率・与四球率（チーム設定のイニング数で換算）
  k9: number | null
  bb9: number | null
}

export interface TeamStats {
  g: number
  w: number
  l: number
  d: number
  // 勝＋敗が0なら null
  pct: number | null
  runs: number
  runsAllowed: number
}

export interface StatsFilter {
  // null は通算
  season: number | null
  seasonStartMonth: number
  // null は全試合
  gameType: GameType | null
  // 大会名（公式戦の大会で絞るとき）
  tournament: string | null
}

const HITS: PaResult[] = ['単打', '二塁打', '三塁打', '本塁打']
const NO_AT_BAT: PaResult[] = ['四球', '敬遠', '死球', '犠打', '犠飛', '打撃妨害', '走塁妨害']
const STRIKEOUTS: PaResult[] = ['空振り三振', '見逃し三振', '振り逃げ']
const BASES_OF: Partial<Record<PaResult, number>> = { 単打: 1, 二塁打: 2, 三塁打: 3, 本塁打: 4 }

export function scoringGameOf(g: StatsGame['game']): ScoringGame {
  return {
    batting_first: g.batting_first,
    lineup_size: g.lineup_size,
    defense_mode: g.defense_mode,
    opponent_innings: g.opponent_innings ?? [],
    scheduled_innings: g.scheduled_innings,
    end_reason: g.end_reason,
  }
}

// 集計の対象（確定した試合で、年度・種類・大会が合うもの）
export function filterGames(games: StatsGame[], f: StatsFilter): StatsGame[] {
  return games.filter(({ game }) => {
    if (game.status !== '確定') return false
    if (f.season !== null && seasonYear(game.game_date, f.seasonStartMonth) !== f.season) return false
    if (f.gameType && game.game_type !== f.gameType) return false
    if (f.tournament && (game.game_type !== '公式戦' || (game.tournament_name ?? '') !== f.tournament)) return false
    return true
  })
}

// 確定した試合のある年度（新しい順）と、その年度の大会名
export function seasonsOf(games: StatsGame[], startMonth: number): number[] {
  return [...new Set(games.filter((g) => g.game.status === '確定').map((g) => seasonYear(g.game.game_date, startMonth)))].sort((a, b) => b - a)
}

export function tournamentsOf(games: StatsGame[], f: Pick<StatsFilter, 'season' | 'seasonStartMonth'>): string[] {
  const names = filterGames(games, { ...f, gameType: '公式戦', tournament: null })
    .map((g) => g.game.tournament_name?.trim())
    .filter((n): n is string => !!n)
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'ja'))
}

function emptyBatting(playerId: string): BattingStats {
  return { playerId, g: 0, pa: 0, ab: 0, h: 0, doubles: 0, triples: 0, hr: 0, tb: 0, rbi: 0, r: 0, so: 0, bb: 0, hbp: 0, sh: 0, sf: 0, sb: 0, cs: 0, gidp: 0, e: 0, avg: null, obp: null, slg: null, ops: null, rispAb: 0, rispH: 0, rispAvg: null, vsRAb: 0, vsRH: 0, vsRAvg: null, vsLAb: 0, vsLH: 0, vsLAvg: null }
}

function emptyPitching(playerId: string): PitchingStats {
  return { playerId, g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, outs: 0, bf: 0, h: 0, hr: 0, r: 0, er: 0, so: 0, bb: 0, hbp: 0, era: null, whip: null, k9: null, bb9: null }
}

export function computeStats(games: StatsGame[], inningsPerGame: number) {
  const batting = new Map<string, BattingStats>()
  const pitching = new Map<string, PitchingStats>()
  const team: TeamStats = { g: 0, w: 0, l: 0, d: 0, pct: null, runs: 0, runsAllowed: 0 }
  const bat = (id: string) => batting.get(id) ?? (batting.set(id, emptyBatting(id)), batting.get(id)!)
  const pit = (id: string) => pitching.get(id) ?? (pitching.set(id, emptyPitching(id)), pitching.get(id)!)

  for (const sg of games) {
    if (sg.game.status !== '確定') continue
    const playerOf = new Map(sg.lineups.filter((r) => r.player_id).map((r) => [r.id, r.player_id!]))

    // ---- チーム ----
    const score = computeScore(scoringGameOf(sg.game), sg.events)
    team.g++
    team.runs += score.our
    team.runsAllowed += score.opponent
    const result = gameResult(sg.game, score)
    if (result === '勝') team.w++
    else if (result === '敗') team.l++
    else team.d++

    // ---- 打撃 ----
    // 試合: 出場の行がある選手（守備・代走だけでも出場）
    for (const pid of new Set(playerOf.values())) bat(pid).g++
    for (const pa of sg.pas) {
      if (!pa.is_offense || !pa.batter_lineup_id) continue
      const pid = playerOf.get(pa.batter_lineup_id)
      if (!pid) continue
      const b = bat(pid)
      b.pa++
      const atBat = !NO_AT_BAT.includes(pa.result)
      const hit = HITS.includes(pa.result)
      if (atBat) b.ab++
      if (hit) b.h++
      if (atBat && (pa.runners_before & 6) !== 0) {
        b.rispAb++
        if (hit) b.rispH++
      }
      if (atBat && pa.opp_pitcher_throws === 'R') {
        b.vsRAb++
        if (hit) b.vsRH++
      }
      if (atBat && pa.opp_pitcher_throws === 'L') {
        b.vsLAb++
        if (hit) b.vsLH++
      }
      if (pa.result === '二塁打') b.doubles++
      if (pa.result === '三塁打') b.triples++
      if (pa.result === '本塁打') b.hr++
      b.tb += BASES_OF[pa.result] ?? 0
      b.rbi += pa.rbi
      if (STRIKEOUTS.includes(pa.result)) b.so++
      if (pa.result === '四球' || pa.result === '敬遠') b.bb++
      if (pa.result === '死球') b.hbp++
      if (pa.result === '犠打') b.sh++
      if (pa.result === '犠飛') b.sf++
      if (pa.result === '併殺' || pa.result === '三重殺') b.gidp++
    }
    for (const e of sg.events) {
      if (!e.is_offense || !e.runner_lineup_id) continue
      const pid = playerOf.get(e.runner_lineup_id)
      if (!pid) continue
      if (e.to_base === 'H') bat(pid).r++
      if (e.reason === '盗塁' && e.to_base !== 'OUT') bat(pid).sb++
      if (e.reason === '盗塁死' || (e.reason === '盗塁' && e.to_base === 'OUT')) bat(pid).cs++
    }
    for (const [lineupId, n] of errorsByFielder(sg.lineups, sg.pas, sg.events)) {
      const pid = playerOf.get(lineupId)
      if (pid) bat(pid).e += n
    }

    // ---- 投手 ----
    const lines =
      sg.game.defense_mode === 'detailed'
        ? computePitchingLines(sg.pas, sg.events)
        : [...sg.summaries].sort((a, b) => a.order_no - b.order_no).map((s) => ({ lineupId: s.lineup_id, ...s }))
    const pitchedInGame = new Set<string>()
    lines.forEach((l, i) => {
      const pid = playerOf.get(l.lineupId)
      if (!pid) return
      const p = pit(pid)
      if (!pitchedInGame.has(pid)) {
        p.g++
        if (i === 0) p.gs++
        pitchedInGame.add(pid)
      }
      p.outs += l.outs
      p.bf += l.bf
      p.h += l.h
      p.hr += l.hr
      p.r += l.r
      p.er += l.er
      p.so += l.so
      p.bb += l.bb
      p.hbp += l.hbp
    })
    for (const d of sg.decisions) {
      const pid = playerOf.get(d.lineup_id)
      if (!pid) continue
      const p = pit(pid)
      if (d.decision === 'W') p.w++
      if (d.decision === 'L') p.l++
      if (d.decision === 'S') p.sv++
      if (d.decision === 'H') p.hld++
    }
  }

  // 計算式は lib/statFormulas.ts（計算ツール /tools と共通）
  for (const b of batting.values()) {
    b.avg = battingAverage(b.h, b.ab)
    b.obp = onBasePercentage(b)
    b.slg = sluggingPercentage(b.tb, b.ab)
    b.ops = onBasePlusSlugging(b.obp, b.slg)
    b.rispAvg = battingAverage(b.rispH, b.rispAb)
    b.vsRAvg = battingAverage(b.vsRH, b.vsRAb)
    b.vsLAvg = battingAverage(b.vsLH, b.vsLAb)
  }
  for (const p of pitching.values()) {
    p.era = earnedRunAverage(p.er, p.outs, inningsPerGame)
    p.whip = walksAndHitsPerInning(p.h, p.bb, p.outs)
    p.k9 = strikeoutsPerGame(p.so, p.outs, inningsPerGame)
    p.bb9 = walksPerGame(p.bb, p.outs, inningsPerGame)
  }
  team.pct = team.w + team.l > 0 ? team.w / (team.w + team.l) : null

  return {
    batting: [...batting.values()],
    pitching: [...pitching.values()].filter((p) => p.g > 0 || p.w + p.l + p.sv + p.hld > 0),
    team,
  }
}

// 規定打席・規定投球回（docs/score-spec.md 決定事項13）。games は集計した確定試合の数
export interface Qualification {
  games: number
  paRate: number
  ipRate: number
  // 規定打席（打席数）と規定投球回（回。端数あり）
  pa: number
  ip: number
}

export function qualification(games: number, paRate: number, ipRate: number): Qualification {
  return { games, paRate, ipRate, pa: games * paRate, ip: games * ipRate }
}

// 浮動小数の誤差（3×1.1 など）で規定ちょうどの選手を外さないよう、少しだけ余裕を持たせる
const EPS = 1e-9

export function isQualifiedBatter(b: Pick<BattingStats, 'pa'>, q: Qualification): boolean {
  return b.pa + EPS >= q.pa
}

export function isQualifiedPitcher(p: Pick<PitchingStats, 'outs'>, q: Qualification): boolean {
  return p.outs / 3 + EPS >= q.ip
}

// 規定の表示「22」「16.5」
export function formatQualify(n: number): string {
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}

// ---- ランキング（docs/score-spec.md 決定事項3・15） ----
// - 各部門の上位3位まで。同じ値は同じ順位（1位が2人なら次は3位）。3位に並んだ選手は全員入れる
// - 率の部門（打率・出塁率・OPS・防御率・WHIP）は規定以上の選手だけ、数の部門は全員（0は載せない）
// - 助っ人は対象外（exclude に渡す）
export type RankingKey = 'avg' | 'hr' | 'rbi' | 'h' | 'sb' | 'obp' | 'ops' | 'era' | 'w' | 'so' | 'sv' | 'whip'

export interface RankingEntry {
  rank: number
  playerId: string
  value: number
}

export interface RankingCategory {
  key: RankingKey
  group: 'batting' | 'pitching'
  // 部門名「首位打者」と、値の名前「打率」
  title: string
  label: string
  // 率の部門（規定以上だけが対象）
  rate: boolean
  // 小さいほど上（防御率・WHIP）
  ascending: boolean
  entries: RankingEntry[]
  // 率の部門で、規定に達した選手が1人もいない
  noQualified: boolean
}

interface RankingDef<T> {
  key: RankingKey
  title: string
  label: string
  value: (s: T) => number | null
  rate?: boolean
  ascending?: boolean
}

const BATTING_RANKINGS: RankingDef<BattingStats>[] = [
  { key: 'avg', title: '首位打者', label: '打率', value: (b) => b.avg, rate: true },
  { key: 'hr', title: '最多本塁打', label: '本塁打', value: (b) => b.hr },
  { key: 'rbi', title: '最多打点', label: '打点', value: (b) => b.rbi },
  { key: 'h', title: '最多安打', label: '安打', value: (b) => b.h },
  { key: 'sb', title: '最多盗塁', label: '盗塁', value: (b) => b.sb },
  { key: 'obp', title: '最高出塁率', label: '出塁率', value: (b) => b.obp, rate: true },
  { key: 'ops', title: '最高OPS', label: 'OPS', value: (b) => b.ops, rate: true },
]

const PITCHING_RANKINGS: RankingDef<PitchingStats>[] = [
  { key: 'era', title: '最優秀防御率', label: '防御率', value: (p) => p.era, rate: true, ascending: true },
  { key: 'w', title: '最多勝', label: '勝', value: (p) => p.w },
  { key: 'so', title: '最多奪三振', label: '奪三振', value: (p) => p.so },
  { key: 'sv', title: '最多セーブ', label: 'セーブ', value: (p) => p.sv },
  { key: 'whip', title: '最高WHIP', label: 'WHIP', value: (p) => p.whip, rate: true, ascending: true },
]

export const RANKING_TOP = 3

// 小数の誤差（OPS＝出塁率＋長打率の足し算など）で、同じ値を別の順位にしない
const SAME = 1e-9

function rankCategory<T extends { playerId: string }>(
  def: RankingDef<T>,
  group: RankingCategory['group'],
  rows: T[],
  qualified: (s: T) => boolean,
  tieOrder: (a: string, b: string) => number
): RankingCategory {
  const rate = !!def.rate
  const ascending = !!def.ascending
  const pool = rows.filter((s) => !rate || qualified(s))
  const valued = pool
    .map((s) => ({ playerId: s.playerId, value: def.value(s) }))
    .filter((e): e is { playerId: string; value: number } => e.value !== null && (rate || e.value > 0))
    .sort((a, b) => (Math.abs(a.value - b.value) < SAME ? tieOrder(a.playerId, b.playerId) : ascending ? a.value - b.value : b.value - a.value))
  const entries: RankingEntry[] = []
  valued.forEach((e, i) => {
    const prev = entries[i - 1]
    const rank = prev && Math.abs(prev.value - e.value) < SAME ? prev.rank : i + 1
    if (rank <= RANKING_TOP) entries.push({ rank, ...e })
  })
  return { key: def.key, group, title: def.title, label: def.label, rate, ascending, entries, noQualified: rate && pool.length === 0 }
}

export function computeRankings(
  stats: { batting: BattingStats[]; pitching: PitchingStats[] },
  q: Qualification,
  options: { exclude?: Set<string>; tieOrder?: (a: string, b: string) => number } = {}
): RankingCategory[] {
  const exclude = options.exclude ?? new Set<string>()
  const tieOrder = options.tieOrder ?? ((a, b) => a.localeCompare(b))
  const batting = stats.batting.filter((b) => !exclude.has(b.playerId))
  const pitching = stats.pitching.filter((p) => !exclude.has(p.playerId))
  return [
    ...BATTING_RANKINGS.map((d) => rankCategory(d, 'batting', batting, (b) => isQualifiedBatter(b, q), tieOrder)),
    ...PITCHING_RANKINGS.map((d) => rankCategory(d, 'pitching', pitching, (p) => isQualifiedPitcher(p, q), tieOrder)),
  ]
}
