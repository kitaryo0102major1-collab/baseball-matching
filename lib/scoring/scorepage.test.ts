import { describe, expect, it } from 'vitest'
import type { LineupRow } from '../lineup'
import { buildBetweenRecord, predictBetween } from './between'
import { computeBoxScore, errorsByFielder } from './boxscore'
import { suggestDecisions } from './decisions'
import { withEarned } from './earned'
import { deletePlate, insertPlateBefore, replacePlate, stateBefore } from './edit'
import { plateNotation } from './notation'
import { predictPlay } from './predict'
import { buildPlateRecord } from './record'
import { computeGameState, type ScoringGame } from './state'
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
const lineup = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((p, i) => row(`p${i + 1}`, i + 1, { position: p as LineupRow['position'] }))

const game = (over: Partial<ScoringGame> = {}): ScoringGame => ({
  batting_first: true,
  lineup_size: 9,
  defense_mode: 'summary',
  opponent_innings: [],
  scheduled_innings: 7,
  ...over,
})

type Step = PaResult | { result: PaResult; dir?: number; fielders?: string } | { between: Parameters<typeof predictBetween>[0]; targets: ('1' | '2' | '3')[]; errorPosition?: number }

function run(g: ScoringGame, rows: LineupRow[], steps: Step[]) {
  const pas: PlateAppearance[] = []
  const events: RunnerEvent[] = []
  let n = 0
  for (const step of steps) {
    const state = computeGameState(g, rows, pas, events)
    if (typeof step === 'object' && 'between' in step) {
      const moves = withEarned(predictBetween(step.between, state.bases, step.targets), state.bases, null, events, state.inning).map((m) =>
        step.errorPosition ? { ...m, errorPosition: step.errorPosition } : m
      )
      events.push(...buildBetweenRecord(state, moves, () => `id${++n}`))
      continue
    }
    const s = typeof step === 'string' ? { result: step } : step
    const p = predictPlay(s.result, state.bases, state.outs)
    const moves = state.isOffense ? p.moves : withEarned(p.moves, state.bases, state.opponentSlot, events, state.inning)
    const rec = buildPlateRecord(
      state,
      {
        result: s.result,
        moves,
        rbi: p.rbi,
        fielders: 'fielders' in s ? s.fielders ?? null : null,
        direction: 'dir' in s && s.dir ? { pos: s.dir, x: 0.5, y: 0.5 } : null,
        oppPitcherThrows: state.isOffense ? 'R' : null,
      },
      () => `id${++n}`
    )
    pas.push(rec.pa)
    events.push(...rec.events)
  }
  return { pas, events }
}

const K3: PaResult[] = ['空振り三振', '空振り三振', '空振り三振']

describe('打席の短い表記', () => {
  const pa = (result: PaResult, direction_pos: number | null = null, fielders: string | null = null) => ({ result, direction_pos, fielders })
  it('例: 右安・遊ゴ・三振・四球・左本', () => {
    expect([plateNotation(pa('単打', 9)), plateNotation(pa('ゴロ', null, '6-3')), plateNotation(pa('空振り三振')), plateNotation(pa('四球')), plateNotation(pa('本塁打', 7))]).toEqual([
      '右安',
      '遊ゴ',
      '三振',
      '四球',
      '左本',
    ])
  })
  it('長打・フライ・犠打・失策・併殺', () => {
    expect([plateNotation(pa('二塁打', 7)), plateNotation(pa('三塁打', 8)), plateNotation(pa('フライ', 8)), plateNotation(pa('犠打', 1)), plateNotation(pa('失策出塁', null, '6'))]).toEqual([
      '左２',
      '中３',
      '中飛',
      '投犠',
      '遊失',
    ])
    expect(plateNotation(pa('併殺', null, '6-4-3'))).toBe('遊併')
  })
  it('位置がないとき', () => {
    expect([plateNotation(pa('単打')), plateNotation(pa('見逃し三振')), plateNotation(pa('死球')), plateNotation(pa('ゴロ'))]).toEqual(['安打', '見三振', '死球', 'ゴロ'])
  })
})

describe('スコアボード', () => {
  it('回ごとの得点・安打・失策（投手ごとの合計の試合）', () => {
    const g = game({ opponent_innings: [0, 2] })
    const { pas, events } = run(g, lineup, [{ result: '本塁打', dir: 7 }, ...K3, '単打', ...K3])
    const box = computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [{ lineup_id: 'p1', order_no: 1, outs: 6, bf: 9, h: 3, r: 2, er: 2, bb: 0, hbp: 0, so: 2, hr: 0 }] })
    expect(box.line.top.slice(0, 3)).toEqual(['1', '0', ''])
    expect(box.line.bottom.slice(0, 3)).toEqual(['0', '2', ''])
    expect(box.line.topTotals).toEqual({ r: 1, h: 2, e: 0 })
    expect(box.line.bottomTotals).toEqual({ r: 2, h: 3, e: 0 })
    expect(box.line.top).toHaveLength(7)
  })

  it('後攻が勝って裏をしなかった回は x', () => {
    const g = game({ batting_first: false, scheduled_innings: 2, opponent_innings: [0, 0] })
    const { pas, events } = run(g, lineup, ['本塁打', ...K3])
    const box = computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [] })
    expect(box.line.top).toEqual(['0', '0'])
    expect(box.line.bottom).toEqual(['1', 'x'])
  })

  it('サヨナラは得点に x を付ける', () => {
    const g = game({ batting_first: false, scheduled_innings: 1, opponent_innings: [0] })
    const { pas, events } = run(g, lineup, ['本塁打'])
    expect(computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [] }).line.bottom).toEqual(['1x'])
  })
})

describe('打撃の表', () => {
  it('打数・安打・打点・得点・三振・四球・盗塁', () => {
    const g = game()
    const { pas, events } = run(g, lineup, ['四球', { between: '盗塁', targets: ['1'] }, { result: '二塁打', dir: 7 }, '犠飛', '空振り三振'])
    const box = computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [] })
    const [b1, b2, b3, b4] = box.ourBatting
    expect(b1).toMatchObject({ ab: 0, h: 0, bb: 1, sb: 1, r: 1 })
    expect(b2).toMatchObject({ ab: 1, h: 1, rbi: 1, r: 0 })
    expect(b2.plates.map((p) => p.label)).toEqual(['左２'])
    // 犠飛は打数に入らない（二塁走者は還らないので打点0）
    expect(b3).toMatchObject({ ab: 0, rbi: 0 })
    expect(b4).toMatchObject({ ab: 1, so: 1 })
  })

  it('交代した選手は字下げの行になる', () => {
    const rows = [...lineup, row('ph', 1, { entry_type: '代打', entered_at: 3 })]
    const g = game()
    const { pas, events } = run(g, rows, ['単打', '単打', '空振り三振'])
    const slot1 = computeBoxScore({ game: g, rows, pas, events, summaries: [] }).ourBatting.filter((l) => l.slot === 1)
    expect(slot1.map((l) => [l.lineupId, l.sub, l.entryLabel])).toEqual([
      ['p1', false, null],
      ['ph', true, '代打'],
    ])
  })

  it('失策はその時の守備位置の選手に付く（打席の失策と、打席の間の失策）', () => {
    const g = game({ batting_first: false, defense_mode: 'detailed' })
    const { pas, events } = run(g, lineup, [{ result: '失策出塁', fielders: '6' }, { between: '失策', targets: ['1'], errorPosition: 4 }])
    const errors = errorsByFielder(lineup, pas, events)
    expect(errors.get('p6')).toBe(1)
    expect(errors.get('p4')).toBe(1)
    expect(events.find((e) => !e.plate_appearance_id)?.error_position).toBe(4)
    const box = computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [] })
    // 自チーム（後攻）の失策が2
    expect(box.line.bottomTotals.e).toBe(2)
    expect(box.ourBatting.find((l) => l.lineupId === 'p6')?.e).toBe(1)
  })

  it('相手も1打席ずつなら相手の打撃も出す', () => {
    const g = game({ batting_first: false, defense_mode: 'detailed' })
    const { pas, events } = run(g, lineup, ['単打', { result: '本塁打', dir: 8 }])
    const opp = computeBoxScore({ game: g, rows: lineup, pas, events, summaries: [] }).opponentBatting!
    expect(opp[0]).toMatchObject({ opponentSlot: 1, h: 1, r: 1 })
    expect(opp[1]).toMatchObject({ h: 1, rbi: 2, r: 1 })
    expect(opp[1].plates[0].label).toBe('中本')
  })
})

describe('投手の勝敗S の候補', () => {
  const relief = row('relief', 1, { entry_type: '守備', position: '1', entered_at: 40 })
  const summaries = (outsStarter: number, outsRelief: number) => [
    { lineup_id: 'p1', order_no: 1, outs: outsStarter, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 },
    { lineup_id: 'relief', order_no: 2, outs: outsRelief, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 },
  ]

  it('先発が規定の回を投げて勝てば先発が勝ち、最後の救援がリード3点以内で S', () => {
    const g = game({ opponent_innings: [0, 0, 0, 0, 0, 0, 1] })
    // 1回表に2点。救援は打席40（7回表あたり）から
    const steps: Step[] = ['本塁打', '本塁打', ...K3]
    for (let i = 0; i < 6; i++) steps.push(...K3)
    const { pas, events } = run(g, [...lineup, relief], steps)
    const d = suggestDecisions({ game: g, rows: [...lineup, relief], pas, events, summaries: summaries(18, 3) })
    expect(d).toEqual({ W: 'p1', L: null, S: 'relief', H: [] })
  })

  it('先発が規定に足りなければ、救援で投球回が多い投手が勝ち', () => {
    const g = game({ opponent_innings: [0, 0, 0, 0, 0, 0, 0] })
    const steps: Step[] = ['本塁打', ...K3]
    for (let i = 0; i < 6; i++) steps.push(...K3)
    const early = row('early', 1, { entry_type: '守備', position: '1', entered_at: 6 })
    const rows = [...lineup, early]
    const { pas, events } = run(g, rows, steps)
    const d = suggestDecisions({
      game: g,
      rows,
      pas,
      events,
      summaries: [
        { lineup_id: 'p1', order_no: 1, outs: 6, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 },
        { lineup_id: 'early', order_no: 2, outs: 15, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 },
      ],
    })
    expect(d.W).toBe('early')
  })

  it('負けは決勝点を許した投手（相手も1打席ずつ）', () => {
    const g = game({ batting_first: false, defense_mode: 'detailed', scheduled_innings: 1 })
    const rows = [...lineup, row('relief', 1, { entry_type: '守備', position: '1', entered_at: 2 })]
    // 先発が四球で出した走者を、救援が本塁打で返される → 決勝点（1点目）は先発の責任
    const { pas, events } = run(g, rows, ['四球', '本塁打', ...K3, ...K3])
    const d = suggestDecisions({ game: g, rows, pas, events, summaries: [] })
    expect(d.L).toBe('p1')
    expect(d.W).toBeNull()
  })

  it('引き分け・没収は候補なし', () => {
    const g = game({ opponent_innings: [0] })
    const { pas, events } = run(g, lineup, K3)
    expect(suggestDecisions({ game: g, rows: lineup, pas, events, summaries: [] })).toEqual({ W: null, L: null, S: null, H: [] })
    expect(suggestDecisions({ game: { ...g, end_reason: '没収' }, rows: lineup, pas, events, summaries: [] }).W).toBeNull()
  })
})

describe('打席の修正・削除・挿入', () => {
  const g = game()

  it('単打を三振に直すと、その走者のあとの盗塁は消え、塁状況とアウトが直る', () => {
    const { pas, events } = run(g, lineup, ['単打', { between: '盗塁', targets: ['1'] }, '単打'])
    const target = pas[0]
    const before = stateBefore(g, lineup, pas, events, target.id)
    const p = predictPlay('空振り三振', before.bases, before.outs)
    const rec = buildPlateRecord(before, { result: '空振り三振', moves: p.moves, rbi: 0, fielders: null, direction: null, oppPitcherThrows: 'R' }, () => 'new')
    const after = replacePlate(g, lineup, pas, events, target.id, rec)
    expect(after.pas.map((x) => x.result)).toEqual(['空振り三振', '単打'])
    expect(after.events.some((e) => e.reason === '盗塁')).toBe(false)
    expect(after.pas[1].runners_before).toBe(0)
    const s = computeGameState(g, lineup, after.pas, after.events)
    expect(s.outs).toBe(1)
    expect(s.bases['1']?.lineupId).toBe('p2')
  })

  it('削除すると以降の通し番号が詰まる', () => {
    const { pas, events } = run(g, lineup, ['単打', '空振り三振', '四球'])
    const after = deletePlate(g, lineup, pas, events, pas[1].id)
    expect(after.pas.map((p) => [p.seq, p.result])).toEqual([
      [1, '単打'],
      [2, '四球'],
    ])
    // 四球で一塁走者が押し出される
    expect(after.events.filter((e) => e.from_base === '1')).toHaveLength(1)
  })

  it('打席の前に挿入すると、そこから通し番号がずれ、以降の走者も付け替わる', () => {
    const { pas, events } = run(g, lineup, ['単打', '単打'])
    const before = stateBefore(g, lineup, pas, events, pas[1].id)
    const p = predictPlay('四球', before.bases, before.outs)
    const rec = buildPlateRecord(before, { result: '四球', moves: p.moves, rbi: 0, fielders: null, direction: null, oppPitcherThrows: 'R' }, () => 'ins')
    const after = insertPlateBefore(g, lineup, pas, events, pas[1].id, rec)
    expect(after.pas.map((p) => [p.seq, p.result])).toEqual([
      [1, '単打'],
      [2, '四球'],
      [3, '単打'],
    ])
    expect(after.pas[2].runners_before).toBe(3)
    expect(new Set(after.events.map((e) => e.seq)).size).toBe(after.events.length)
  })
})
