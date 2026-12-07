import { describe, expect, it } from 'vitest'
import type { LineupRow } from './lineup'
import {
  filterSpray,
  formatShare,
  gameLogs,
  hasBattingRecord,
  playerSeasons,
  playerStats,
  seasonTable,
  sprayBatted,
  sprayKind,
  sprayPoints,
  sprayShares,
  spraySide,
} from './playerStats'
import { predictPlay } from './scoring/predict'
import { buildPlateRecord } from './scoring/record'
import { computeGameState } from './scoring/state'
import type { PaResult, PlateAppearance, RunnerEvent } from './scoring/types'
import { withEarned } from './scoring/earned'
import { computeStats, filterGames, scoringGameOf, type StatsGame } from './stats'

let created = 0
let ids = 0

function lineupFor(gameKey: string): LineupRow[] {
  return ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((p, i) => {
    created++
    return {
      id: `${gameKey}-${p}`,
      player_id: p,
      guest_name: null,
      guest_bats: null,
      guest_throws: null,
      batting_slot: i + 1,
      position: String(i + 1) as LineupRow['position'],
      entry_type: '先発',
      entered_at: null,
      created_at: `2026-01-01T00:00:${String(created % 60).padStart(2, '0')}Z`,
    }
  })
}

// 打席の結果と、打球方向（守備位置と座標）。direction を省くと記録なし
type Step = PaResult | { result: PaResult; direction: { pos: number; x: number; y: number } | null }

function makeGame(over: Partial<StatsGame['game']> & { id: string }, steps: Step[], extra: Partial<StatsGame> = {}): StatsGame {
  const game: StatsGame['game'] = {
    game_date: '2026-05-10',
    game_type: '練習試合',
    tournament_name: null,
    opponent_name: '相手',
    status: '確定',
    batting_first: true,
    lineup_size: 9,
    defense_mode: 'summary',
    opponent_innings: [0, 0, 0, 0, 0, 0, 0],
    scheduled_innings: 7,
    end_reason: '通常',
    forfeit_result: null,
    ...over,
  }
  const rows = lineupFor(over.id)
  const g = scoringGameOf(game)
  const pas: PlateAppearance[] = []
  const events: RunnerEvent[] = []
  for (const step of steps) {
    const { result, direction } = typeof step === 'string' ? { result: step, direction: null } : step
    const state = computeGameState(g, rows, pas, events)
    const p = predictPlay(result, state.bases, state.outs)
    const moves = state.isOffense ? p.moves : withEarned(p.moves, state.bases, state.opponentSlot, events, state.inning)
    const rec = buildPlateRecord(
      state,
      { result, moves, rbi: p.rbi, fielders: result === '失策出塁' ? '6' : null, direction, oppPitcherThrows: state.isOffense ? (pas.length % 2 ? 'L' : 'R') : null },
      () => `x${++ids}`
    )
    pas.push(rec.pa)
    events.push(...rec.events)
  }
  return { game, lineups: rows, pas, events, summaries: [], decisions: [], ...extra }
}

const opts = { seasonStartMonth: 4, inningsPerGame: 7 }
const LEFT = { pos: 7, x: 0.2, y: 0.3 }
const SS = { pos: 6, x: 0.39, y: 0.5 }
const CENTER = { pos: 8, x: 0.5, y: 0.16 }
const RIGHT = { pos: 9, x: 0.82, y: 0.3 }

// A は毎試合1番。9人で一巡するので、A の打席は 1・10・19…番目の打席
function aPlates(results: Step[]): Step[] {
  const out: Step[] = []
  results.forEach((r, i) => {
    if (i > 0) out.push(...Array<PaResult>(8).fill('空振り三振'))
    out.push(r)
  })
  return out
}

// 2025年度（4月始まり）: 2026-03-01、2026年度: 2026-05-10 と 2026-06-01
const g1 = makeGame({ id: 'g1', game_date: '2026-03-01', opponent_name: 'ベアーズ' }, aPlates([{ result: '単打', direction: LEFT }, { result: 'ゴロ', direction: SS }]), {
  summaries: [{ lineup_id: 'g1-A', order_no: 1, outs: 21, bf: 25, h: 4, r: 2, er: 1, bb: 2, hbp: 0, so: 8, hr: 0 }],
  decisions: [{ lineup_id: 'g1-A', decision: 'W' }],
})
const g2 = makeGame({ id: 'g2', game_date: '2026-05-10', opponent_name: 'イーグルス', game_type: '公式戦', tournament_name: '春季大会' }, aPlates([{ result: '本塁打', direction: CENTER }, { result: 'フライ', direction: RIGHT }, '四球']))
const g3 = makeGame({ id: 'g3', game_date: '2026-06-01', opponent_name: 'ホークス' }, aPlates([{ result: '失策出塁', direction: SS }, '空振り三振', { result: '二塁打', direction: null }]), {
  summaries: [
    { lineup_id: 'g3-B', order_no: 1, outs: 15, bf: 20, h: 5, r: 3, er: 3, bb: 1, hbp: 1, so: 4, hr: 1 },
    { lineup_id: 'g3-A', order_no: 2, outs: 6, bf: 7, h: 1, r: 0, er: 0, bb: 0, hbp: 0, so: 3, hr: 0 },
  ],
  decisions: [{ lineup_id: 'g3-A', decision: 'S' }],
})
// 入力中の試合は数えない
const g4 = makeGame({ id: 'g4', game_date: '2026-06-10', status: '入力中' }, aPlates([{ result: '本塁打', direction: LEFT }]))
const games = [g1, g2, g3, g4]

describe('選手の成績（成績の画面と同じ数字）', () => {
  it('年度・通算とも、チーム全体を computeStats したときのその選手の行と一致する', () => {
    for (const season of [2026, 2025, null]) {
      const all = computeStats(filterGames(games, { season, seasonStartMonth: 4, gameType: null, tournament: null }), 7)
      const mine = playerStats(games, 'A', season, opts)
      expect(mine.batting).toEqual(all.batting.find((b) => b.playerId === 'A'))
      expect(mine.pitching).toEqual(all.pitching.find((p) => p.playerId === 'A') ?? null)
    }
  })

  it('打撃・投手の数字（通算）', () => {
    const { batting, pitching } = playerStats(games, 'A', null, opts)
    // 単打・ゴロ・本塁打・フライ・四球・失策出塁・三振・二塁打 → 7打数3安打
    expect(batting).toMatchObject({ g: 3, pa: 8, ab: 7, h: 3, hr: 1, bb: 1, doubles: 1 })
    expect(pitching).toMatchObject({ g: 2, w: 1, sv: 1, outs: 27, so: 11, er: 1 })
  })

  it('得点圏・対左右（打席の記録がなければ null）', () => {
    const { batting } = playerStats(games, 'A', 2025, opts)
    // 2025年度の A の打席は走者なし
    expect(batting!.rispAb).toBe(0)
    expect(batting!.rispAvg).toBeNull()
    expect(batting!.vsRAb + batting!.vsLAb).toBe(2)
  })

  it('打撃のカードを出すか', () => {
    const b = playerStats(games, 'A', null, opts).batting
    expect(hasBattingRecord(b, null)).toBe(true)
    expect(hasBattingRecord(null, null)).toBe(false)
    // 打席がなく投手の記録があるときは出さない、投手の記録もなければ出す（守備だけの出場）
    const noPa = { ...b!, pa: 0 }
    expect(hasBattingRecord(noPa, playerStats(games, 'A', null, opts).pitching)).toBe(false)
    expect(hasBattingRecord(noPa, null)).toBe(true)
  })
})

describe('年度別の成績', () => {
  it('出場した年度（新しい順）と、年度ごとの行＋通算の行', () => {
    expect(playerSeasons(games, 'A', 4)).toEqual([2026, 2025])
    expect(playerSeasons(games, 'A', 1)).toEqual([2026])
    const t = seasonTable(games, 'A', opts)
    expect(t.batting.map((r) => r.season)).toEqual([2026, 2025, null])
    expect(t.batting.map((r) => r.stats.h)).toEqual([2, 1, 3])
    expect(t.batting[2].stats.pa).toBe(t.batting[0].stats.pa + t.batting[1].stats.pa)
    expect(t.pitching.map((r) => [r.season, r.stats.outs])).toEqual([
      [2026, 6],
      [2025, 21],
      [null, 27],
    ])
  })

  it('投手の記録がない選手は投手の表が空', () => {
    expect(seasonTable(games, 'C', opts).pitching).toEqual([])
  })
})

describe('試合ごとの記録', () => {
  it('確定した試合を新しい順に、打席の表記（スコアページと同じ）と投手成績', () => {
    const logs = gameLogs(games, 'A', null, 4)
    expect(logs.map((l) => l.gameId)).toEqual(['g3', 'g2', 'g1'])
    expect(logs.map((l) => l.opponent)).toEqual(['ホークス', 'イーグルス', 'ベアーズ'])
    expect(logs[2].plates.map((p) => p.label)).toEqual(['左安', '遊ゴ'])
    expect(logs[1].plates.map((p) => p.label)).toEqual(['中本', '右飛', '四球'])
    expect(logs[0].plates.map((p) => p.label)).toEqual(['遊失', '三振', '二塁打'])
    expect(logs[1].tournament).toBe('春季大会')
    expect(logs[2].pitching).toMatchObject({ outs: 21, so: 8, decisions: ['W'] })
    expect(logs[1].pitching).toBeNull()
    expect(logs[0].pitching).toMatchObject({ outs: 6, bf: 7, decisions: ['S'] })
  })

  it('年度で絞る', () => {
    expect(gameLogs(games, 'A', 2025, 4).map((l) => l.gameId)).toEqual(['g1'])
  })

  it('「相手も1打席ずつ」の試合は打席の記録から投手成績を出す', () => {
    // 後攻。1回表に A（投手は守備位置1の A）が3者三振
    const d = makeGame({ id: 'd1', batting_first: false, defense_mode: 'detailed', scheduled_innings: 1, opponent_innings: [] }, ['空振り三振', '空振り三振', '空振り三振'])
    const [log] = gameLogs([d], 'A', null, 1)
    expect(log.pitching).toMatchObject({ outs: 3, bf: 3, so: 3, r: 0 })
    expect(log.plates).toEqual([])
  })
})

describe('打球方向の分布図', () => {
  it('座標を記録した打席だけ（入力中の試合・座標なしは除く）', () => {
    const pts = sprayPoints(games, 'A', null, 4)
    expect(pts.map((p) => p.label)).toEqual(['左安', '遊ゴ', '中本', '右飛', '遊失'])
    expect(pts.map((p) => p.kind)).toEqual(['hit', 'out', 'hit', 'out', 'error'])
    expect(sprayPoints(games, 'B', null, 4)).toEqual([])
  })

  it('結果の種類と打球の種類', () => {
    expect(sprayKind('三塁打')).toBe('hit')
    expect(sprayKind('失策出塁')).toBe('error')
    expect(sprayKind('併殺')).toBe('out')
    expect(sprayKind('野選')).toBe('out')
    expect(sprayBatted('ゴロ')).toBe('ground')
    expect(sprayBatted('併殺')).toBe('ground')
    expect(sprayBatted('ライナー')).toBe('air')
    expect(sprayBatted('犠飛')).toBe('air')
    expect(sprayBatted('単打')).toBeNull()
    expect(sprayBatted('失策出塁')).toBeNull()
  })

  it('左・中・右は守備位置で、位置がなければ本塁からの角度で分ける', () => {
    expect(spraySide(0.39, 0.5, 6)).toBe('left')
    expect(spraySide(0.61, 0.5, 4)).toBe('right')
    expect(spraySide(0.5, 0.66, 1)).toBe('center')
    expect(spraySide(0.1, 0.5)).toBe('left')
    expect(spraySide(0.9, 0.5)).toBe('right')
    expect(spraySide(0.55, 0.2)).toBe('center')
  })

  it('絞り込みと方向別の割合', () => {
    const pts = sprayPoints(games, 'A', null, 4)
    expect(filterSpray(pts, 'all')).toHaveLength(5)
    expect(filterSpray(pts, 'hit').map((p) => p.label)).toEqual(['左安', '中本'])
    expect(filterSpray(pts, 'ground').map((p) => p.label)).toEqual(['遊ゴ'])
    expect(filterSpray(pts, 'air').map((p) => p.label)).toEqual(['右飛'])
    const s = sprayShares(pts)
    // 左: 左安・遊ゴ・遊失、中: 中本、右: 右飛
    expect(s.left).toEqual({ n: 3, share: 0.6 })
    expect(s.center.n).toBe(1)
    expect(s.right.n).toBe(1)
    expect(formatShare(s.left.share)).toBe('60%')
    expect(sprayShares([]).left.share).toBeNull()
    expect(formatShare(null)).toBe('-')
  })
})
