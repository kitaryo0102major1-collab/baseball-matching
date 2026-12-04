import { describe, expect, it } from 'vitest'
import type { LineupRow } from '../lineup'
import { buildBetweenRecord, lastOperationWithInnings, predictBetween, withoutInning } from './between'
import { withEarned } from './earned'
import { computePitchingLines, inningsLabel, pitchersInOrder } from './pitching'
import { predictPlay } from './predict'
import { buildPlateRecord } from './record'
import { computeGameState, fielderAt, type ScoringGame } from './state'
import type { PaResult, PlateAppearance, RunnerEvent } from './types'

let created = 0
function row(id: string, slot: number | null, over: Partial<LineupRow> = {}): LineupRow {
  created++
  return {
    id,
    player_id: null,
    guest_name: id,
    guest_bats: null,
    guest_throws: null,
    batting_slot: slot,
    position: null,
    entry_type: '先発',
    entered_at: null,
    created_at: `2026-01-01T00:00:${String(created).padStart(2, '0')}Z`,
    ...over,
  }
}
// 9人。1番が投手（守備位置1）、6番が遊撃手
const positions = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const lineup = positions.map((p, i) => row(`p${i + 1}`, i + 1, { position: p as LineupRow['position'] }))

const game = (over: Partial<ScoringGame> = {}): ScoringGame => ({
  batting_first: true,
  lineup_size: 9,
  defense_mode: 'summary',
  opponent_innings: [],
  scheduled_innings: 7,
  ...over,
})

type Step = PaResult | { between: Parameters<typeof predictBetween>[0]; targets: ('1' | '2' | '3')[] }

// 攻撃・守備（相手も1打席ずつ）を状態どおりに進める。守備の得点には自責点の予想を付ける
function run(g: ScoringGame, rows: LineupRow[], steps: Step[]) {
  const pas: PlateAppearance[] = []
  const events: RunnerEvent[] = []
  let n = 0
  for (const step of steps) {
    const state = computeGameState(g, rows, pas, events)
    if (typeof step === 'string') {
      const p = predictPlay(step, state.bases, state.outs)
      const moves = state.isOffense ? p.moves : withEarned(p.moves, state.bases, state.opponentSlot, events, state.inning)
      const rec = buildPlateRecord(
        state,
        { result: step, moves, rbi: p.rbi, fielders: step === '失策出塁' ? '6' : null, direction: null, oppPitcherThrows: state.isOffense ? 'R' : null },
        () => `id${++n}`
      )
      pas.push(rec.pa)
      events.push(...rec.events)
    } else {
      const moves = withEarned(predictBetween(step.between, state.bases, step.targets), state.bases, null, events, state.inning)
      events.push(...buildBetweenRecord(state, moves, () => `id${++n}`))
    }
  }
  return { pas, events, state: computeGameState(g, rows, pas, events) }
}

const threeOuts: PaResult[] = ['空振り三振', 'フライ', 'ゴロ']

describe('試合の終わり', () => {
  it('投手ごとの合計: 7回裏まで相手の得点を入れると試合終了（同点でなければ）', () => {
    const innings = [0, 0, 0, 0, 0, 1, 0]
    const steps = Array.from({ length: 7 }, () => threeOuts).flat()
    const { state } = run(game({ opponent_innings: innings }), lineup, steps)
    expect(state.over).toEqual({ reason: 'regulation', tied: false })
    expect(state.score).toEqual({ our: 0, opponent: 1 })
  })

  it('先攻で同点のまま7回が終わると「同点」の試合終了。延長（予定イニングを増やす）で8回表へ', () => {
    const steps = Array.from({ length: 7 }, () => threeOuts).flat()
    const g = game({ opponent_innings: [0, 0, 0, 0, 0, 0, 0] })
    expect(run(g, lineup, steps).state.over).toEqual({ reason: 'regulation', tied: true })
    const extended = run({ ...g, scheduled_innings: 8 }, lineup, steps).state
    expect(extended.over).toBeNull()
    expect(extended).toMatchObject({ inning: 8, top: true, isOffense: true })
  })

  it('後攻でリードしていれば、最終回の裏は不要で試合終了', () => {
    // 後攻（自チームは裏）。1回裏に1点、あとは0。7回表まで相手の得点を入れた時点で終わり
    const g = game({ batting_first: false, opponent_innings: [0, 0, 0, 0, 0, 0, 0] })
    const steps: PaResult[] = ['本塁打', ...threeOuts, ...Array.from({ length: 5 }, () => threeOuts).flat()]
    const { state } = run(g, lineup, steps)
    expect(state).toMatchObject({ inning: 7, top: false })
    expect(state.over).toEqual({ reason: 'not_needed', tied: false })
  })

  it('後攻が最終回の裏に勝ち越したらサヨナラで試合終了', () => {
    const g = game({ batting_first: false, scheduled_innings: 1, opponent_innings: [0] })
    const { state } = run(g, lineup, ['本塁打'])
    expect(state.over).toEqual({ reason: 'walkoff', tied: false })
  })

  it('最終回より前は、後攻がリードしていても続く', () => {
    const g = game({ batting_first: false, opponent_innings: [0] })
    const { state } = run(g, lineup, ['本塁打'])
    expect(state.over).toBeNull()
  })

  it('時間切れ・コールドで終えた試合', () => {
    const { state } = run(game({ end_reason: '時間切れ' }), lineup, ['単打'])
    expect(state.over?.reason).toBe('manual')
  })
})

describe('守備（相手も1打席ずつ）', () => {
  const detailed = game({ batting_first: false, defense_mode: 'detailed' })

  it('後攻なら1回表は守備。相手の1番から、投手は守備位置1の選手', () => {
    const s = computeGameState(detailed, lineup, [], [])
    expect(s).toMatchObject({ inning: 1, top: true, isOffense: false, defensePending: false, opponentSlot: 1 })
    expect(s.pitcher?.id).toBe('p1')
  })

  it('相手の打席が進み、3アウトで自チームの攻撃（1回裏）へ', () => {
    const { state, pas } = run(detailed, lineup, ['単打', '四球', '空振り三振', 'フライ', 'ゴロ'])
    expect(pas.every((p) => !p.is_offense && p.pitcher_lineup_id === 'p1')).toBe(true)
    expect(pas.map((p) => p.opponent_batting_slot)).toEqual([1, 2, 3, 4, 5])
    expect(state).toMatchObject({ inning: 1, top: false, isOffense: true, battingSlot: 1 })
  })

  it('次の守備の回は、相手の打順の続きから', () => {
    const { state } = run(detailed, lineup, [...threeOuts, ...threeOuts])
    expect(state).toMatchObject({ inning: 2, top: true, isOffense: false, opponentSlot: 4 })
  })

  it('投手交代は entered_at の打席から反映', () => {
    const rows = [...lineup, row('relief', 1, { entry_type: '守備', position: '1', entered_at: 3 })]
    const { pas } = run(detailed, rows, ['単打', '単打', '単打'])
    expect(pas.map((p) => p.pitcher_lineup_id)).toEqual(['p1', 'p1', 'relief'])
  })

  it('DH の試合は打順の外の投手', () => {
    const rows = [...lineup.map((r) => (r.position === '1' ? { ...r, position: 'DH' as const } : r)), row('dhp', null, { position: '1' })]
    expect(computeGameState(detailed, rows, [], []).pitcher?.id).toBe('dhp')
  })

  it('失策はその時の守備位置の選手（遊撃なら6番の選手）', () => {
    expect(fielderAt(lineup, '6', 1)?.id).toBe('p6')
    const rows = [...lineup, row('ss2', 6, { entry_type: '守備', position: '6', entered_at: 5 })]
    expect(fielderAt(rows, '6', 4)?.id).toBe('p6')
    expect(fielderAt(rows, '6', 5)?.id).toBe('ss2')
  })

  it('自責点: 普通の得点は自責、失策で出た走者の得点は自責なし', () => {
    const { events } = run(detailed, lineup, ['失策出塁', '本塁打'])
    const runs = events.filter((e) => e.to_base === 'H')
    expect(runs).toHaveLength(2)
    // 失策で出た1番の走者は自責なし、本塁打の打者は自責
    expect(runs.find((e) => e.opponent_slot === 1)?.earned).toBe(false)
    expect(runs.find((e) => e.opponent_slot === 2)?.earned).toBe(true)
  })

  it('自責点: 単打の走者は、あとの失策出塁で押し出されても自責。失策で出た打者は自責なし', () => {
    const { events, pas } = run(detailed, lineup, ['単打', '失策出塁', '本塁打'])
    const runs = events.filter((e) => e.to_base === 'H')
    expect(runs.map((e) => [e.opponent_slot, e.earned])).toEqual(
      expect.arrayContaining([
        [1, true],
        [2, false],
        [3, true],
      ])
    )
    expect(computePitchingLines(pas, events)[0]).toMatchObject({ r: 3, er: 2 })
  })

  it('自責点: 打席の間の失策で進んだ走者の得点は自責なし', () => {
    const { events } = run(detailed, lineup, ['二塁打', { between: '失策', targets: ['2'] }, '単打'])
    expect(events.find((e) => e.to_base === 'H')?.earned).toBe(false)
  })

  it('自責点: 捕逸で生還した得点は自責なし、暴投は自責', () => {
    const pb = run(detailed, lineup, ['三塁打', { between: '捕逸', targets: ['3'] }]).events.find((e) => e.to_base === 'H')
    expect(pb?.earned).toBe(false)
    const wp = run(detailed, lineup, ['三塁打', { between: '暴投', targets: ['3'] }]).events.find((e) => e.to_base === 'H')
    expect(wp?.earned).toBe(true)
  })

  it('投手成績を打席の記録から計算する（失点は責任投手に付ける）', () => {
    // 先発 p1: 単打・四球のあと、3人目から救援 relief。救援が二塁打を打たれ2点（どちらも先発の走者）
    const rows = [...lineup, row('relief', 1, { entry_type: '守備', position: '1', entered_at: 3 })]
    const { pas, events } = run(detailed, rows, ['単打', '四球', '二塁打', '空振り三振', '本塁打', 'フライ', 'ゴロ'])
    const lines = computePitchingLines(pas, events)
    expect(lines.map((l) => l.lineupId)).toEqual(['p1', 'relief'])
    const [starter, relief] = lines
    expect(starter).toMatchObject({ bf: 2, h: 1, bb: 1, outs: 0, r: 2, er: 2 })
    // 救援: 二塁打の打者（三塁から本塁打で生還）と本塁打の打者の2点。3アウト
    expect(relief).toMatchObject({ bf: 5, h: 2, hr: 1, so: 1, outs: 3, r: 2, er: 2 })
    expect(inningsLabel(relief.outs)).toBe('1')
  })

  it('打席の間のアウトも、その時の投手のアウトに数える', () => {
    const { pas, events } = run(detailed, lineup, ['単打', { between: '盗塁死', targets: ['1'] }])
    expect(computePitchingLines(pas, events)[0].outs).toBe(1)
  })

  it('投球回の表示', () => {
    expect([inningsLabel(0), inningsLabel(1), inningsLabel(16), inningsLabel(21)]).toEqual(['0', '1/3', '5 1/3', '7'])
  })

  it('投手として出た人（登板順、同じ人は1回）', () => {
    const rows = [...lineup, row('relief', 1, { entry_type: '守備', position: '1', entered_at: 10 })]
    expect(pitchersInOrder(rows).map((r) => r.id)).toEqual(['p1', 'relief'])
  })
})

describe('直前の操作（相手の回の得点）', () => {
  it('最後に入れたのが相手の回の得点なら、それを取り消す', () => {
    // 先攻。1回表に3アウト、1回裏の相手の得点2
    const { pas, events } = run(game({ opponent_innings: [] }), lineup, threeOuts)
    const op = lastOperationWithInnings(true, pas, events, [2])
    expect(op).toEqual({ kind: 'inning', inning: 1, runs: 2 })
    expect(withoutInning([2], 1)).toEqual([])
  })

  it('相手の回の得点のあとに打席を入れたら、打席が直前の操作', () => {
    const g = game({ opponent_innings: [2] })
    const { pas, events } = run(g, lineup, [...threeOuts, '単打'])
    expect(lastOperationWithInnings(true, pas, events, [2])?.kind).toBe('pa')
  })
})
