import { describe, expect, it } from 'vitest'
import type { LineupRow } from './lineup'
import { buildBetweenRecord, predictBetween } from './scoring/between'
import { withEarned } from './scoring/earned'
import { predictPlay } from './scoring/predict'
import { buildPlateRecord } from './scoring/record'
import { computeGameState } from './scoring/state'
import type { PaResult, PlateAppearance, RunnerEvent } from './scoring/types'
import { computeTool, type StatToolId } from './statTools'
import { computeStats, filterGames, formatEra, formatRate, scoringGameOf, seasonsOf, tournamentsOf, type StatsGame } from './stats'

let created = 0
let ids = 0
function row(id: string, player: string, slot: number | null, over: Partial<LineupRow> = {}): LineupRow {
  created++
  return {
    id,
    player_id: player,
    guest_name: null,
    guest_bats: null,
    guest_throws: null,
    batting_slot: slot,
    position: null,
    entry_type: '先発',
    entered_at: null,
    created_at: `2026-01-01T00:00:${String(created % 60).padStart(2, '0')}Z`,
    ...over,
  }
}

// 試合ごとに出場の行の id は別（同じ選手 A〜I が毎試合出る）
function lineupFor(gameKey: string) {
  return ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((p, i) => row(`${gameKey}-${p}`, p, i + 1, { position: String(i + 1) as LineupRow['position'] }))
}

type Step = PaResult | { between: Parameters<typeof predictBetween>[0]; targets: ('1' | '2' | '3')[] }

function makeGame(over: Partial<StatsGame['game']> & { id: string }, rows: LineupRow[], steps: Step[], extra: Partial<StatsGame> = {}): StatsGame {
  const game: StatsGame['game'] = {
    game_date: '2026-05-10',
    game_type: '練習試合',
    tournament_name: null,
    status: '確定',
    batting_first: true,
    lineup_size: 9,
    defense_mode: 'summary',
    opponent_innings: [],
    scheduled_innings: 7,
    end_reason: '通常',
    forfeit_result: null,
    ...over,
  }
  const g = scoringGameOf(game)
  const pas: PlateAppearance[] = []
  const events: RunnerEvent[] = []
  for (const step of steps) {
    const state = computeGameState(g, rows, pas, events)
    if (typeof step === 'object') {
      events.push(...buildBetweenRecord(state, withEarned(predictBetween(step.between, state.bases, step.targets), state.bases, null, events, state.inning), () => `x${++ids}`))
      continue
    }
    const p = predictPlay(step, state.bases, state.outs)
    const moves = state.isOffense ? p.moves : withEarned(p.moves, state.bases, state.opponentSlot, events, state.inning)
    const rec = buildPlateRecord(state, { result: step, moves, rbi: p.rbi, fielders: step === '失策出塁' ? '6' : null, direction: null, oppPitcherThrows: state.isOffense ? 'R' : null }, () => `x${++ids}`)
    pas.push(rec.pa)
    events.push(...rec.events)
  }
  return { game, lineups: rows, pas, events, summaries: [], decisions: [], ...extra }
}

const K3: PaResult[] = ['空振り三振', '空振り三振', '空振り三振']

describe('打撃の集計', () => {
  it('打数・安打・塁打・打率（四死球・犠打飛は打数に入らない）', () => {
    const rows = lineupFor('g1')
    // A: 単打, B: 本塁打（2打点）, C: 四球, D: 犠打, E: 二塁打, F: 死球, G: 併殺 …
    const g = makeGame({ id: 'g1', opponent_innings: [0] }, rows, ['単打', '本塁打', '四球', '犠打', '二塁打', '死球', '併殺'])
    const { batting } = computeStats([g], 7)
    const by = (p: string) => batting.find((b) => b.playerId === p)!
    expect(by('A')).toMatchObject({ pa: 1, ab: 1, h: 1, tb: 1, r: 1, avg: 1 })
    expect(by('B')).toMatchObject({ ab: 1, h: 1, hr: 1, tb: 4, rbi: 2, r: 1 })
    expect(by('C')).toMatchObject({ pa: 1, ab: 0, bb: 1, avg: null })
    expect(by('D')).toMatchObject({ ab: 0, sh: 1 })
    expect(by('E')).toMatchObject({ doubles: 1, tb: 2 })
    expect(by('F')).toMatchObject({ ab: 0, hbp: 1 })
    expect(by('G')).toMatchObject({ ab: 1, gidp: 1 })
    // 出場した9人全員に試合1
    expect(batting.every((b) => b.g === 1)).toBe(true)
  })

  it('同じ選手の出場の行が複数あっても合算する（守備位置の変更・再出場）', () => {
    const rows = [...lineupFor('g2'), row('g2-A2', 'A', 1, { entry_type: '守備', position: '7', entered_at: 2 })]
    // A の単打のあと8人が四球で一巡し、A の2打席目（2打席目以降は守備位置を変えた行）
    const g = makeGame({ id: 'g2', opponent_innings: [0] }, rows, ['単打', ...Array<PaResult>(8).fill('四球'), '単打'])
    expect(new Set(g.pas.filter((p) => p.batter_lineup_id?.startsWith('g2-A')).map((p) => p.batter_lineup_id))).toEqual(new Set(['g2-A', 'g2-A2']))
    const a = computeStats([g], 7).batting.find((b) => b.playerId === 'A')!
    expect(a).toMatchObject({ g: 1, pa: 2, h: 2 })
  })

  it('盗塁・盗塁死と失策（守備位置の選手）', () => {
    const rows = lineupFor('g3')
    const g = makeGame({ id: 'g3', batting_first: false, defense_mode: 'detailed' }, rows, [
      '失策出塁',
      ...K3,
      '単打',
      { between: '盗塁', targets: ['1'] },
      '単打',
      { between: '盗塁死', targets: ['1'] },
    ])
    const { batting } = computeStats([g], 7)
    expect(batting.find((b) => b.playerId === 'F')?.e).toBe(1)
    expect(batting.find((b) => b.playerId === 'A')).toMatchObject({ sb: 1 })
    expect(batting.find((b) => b.playerId === 'B')).toMatchObject({ cs: 1 })
  })

  it('確定していない試合は数えない', () => {
    const g = makeGame({ id: 'g4', status: '入力中', opponent_innings: [0] }, lineupFor('g4'), ['本塁打'])
    expect(computeStats([g], 7).batting).toHaveLength(0)
    expect(computeStats([g], 7).team.g).toBe(0)
  })
})

describe('投手の集計（合計モードと1打席ずつモードが混ざる）', () => {
  // 試合1（投手ごとの合計）: A が先発 6回（18アウト）・自責2、勝ち
  const s1 = makeGame({ id: 's1', opponent_innings: [0, 0, 0, 0, 0, 2, 0] }, lineupFor('s1'), ['本塁打', '本塁打', '本塁打', ...K3], {
    summaries: [
      { lineup_id: 's1-A', order_no: 1, outs: 18, bf: 24, h: 5, r: 2, er: 2, bb: 1, hbp: 0, so: 6, hr: 0 },
      { lineup_id: 's1-B', order_no: 2, outs: 3, bf: 3, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 2, hr: 0 },
    ],
    decisions: [
      { lineup_id: 's1-A', decision: 'W' },
      { lineup_id: 's1-B', decision: 'S' },
    ],
  })
  // 試合2（相手も1打席ずつ・後攻）: A が先発。相手の本塁打で1点（自責1）、3アウト
  const d1 = makeGame({ id: 'd1', batting_first: false, defense_mode: 'detailed', scheduled_innings: 1, game_date: '2026-06-01' }, lineupFor('d1'), ['本塁打', ...K3, ...K3], {
    decisions: [{ lineup_id: 'd1-A', decision: 'L' }],
  })

  it('投球回・自責点・防御率（N=7）、登板・先発・勝敗S', () => {
    const { pitching } = computeStats([s1, d1], 7)
    const a = pitching.find((p) => p.playerId === 'A')!
    expect(a).toMatchObject({ g: 2, gs: 2, w: 1, l: 1, outs: 21, bf: 28, er: 3, r: 3, so: 9, hr: 1 })
    // 防御率 = 3 × 7 ÷ 7回 = 3.00
    expect(a.era).toBeCloseTo(3)
    expect(formatEra(a.era)).toBe('3.00')
    const b = pitching.find((p) => p.playerId === 'B')!
    expect(b).toMatchObject({ g: 1, gs: 0, sv: 1, outs: 3, era: 0 })
  })

  it('防御率は 9回換算にもできる（チーム設定のイニング数）', () => {
    const a = computeStats([s1, d1], 9).pitching.find((p) => p.playerId === 'A')!
    expect(a.era).toBeCloseTo((3 * 9) / 7)
  })

  it('チーム: 試合・勝敗・勝率（引き分けは除く）・得点・失点', () => {
    const tie = makeGame({ id: 't1', opponent_innings: [0] }, lineupFor('t1'), K3)
    const { team } = computeStats([s1, d1, tie], 7)
    expect(team).toMatchObject({ g: 3, w: 1, l: 1, d: 1, runs: 3, runsAllowed: 3 })
    expect(team.pct).toBeCloseTo(0.5)
  })

  it('没収試合は手で指定した勝敗', () => {
    const f = makeGame({ id: 'f1', end_reason: '没収', forfeit_result: '勝ち', opponent_innings: [3] }, lineupFor('f1'), K3)
    expect(computeStats([f], 7).team).toMatchObject({ w: 1, l: 0 })
  })
})

describe('絞り込み', () => {
  const games = [
    makeGame({ id: 'a', game_date: '2026-03-20', opponent_innings: [0] }, lineupFor('a'), K3),
    makeGame({ id: 'b', game_date: '2026-05-01', game_type: '公式戦', tournament_name: '春季大会', opponent_innings: [0] }, lineupFor('b'), K3),
    makeGame({ id: 'c', game_date: '2025-10-01', game_type: '公式戦', tournament_name: '秋季大会', opponent_innings: [0] }, lineupFor('c'), K3),
    makeGame({ id: 'd', game_date: '2026-06-01', status: '入力中', opponent_innings: [0] }, lineupFor('d'), K3),
  ]

  it('年度（4月始まり）', () => {
    // 2026-03-20 は2025年度、2026-05-01 は2026年度
    expect(seasonsOf(games, 4)).toEqual([2026, 2025])
    expect(seasonsOf(games, 1)).toEqual([2026, 2025])
    expect(filterGames(games, { season: 2025, seasonStartMonth: 4, gameType: null, tournament: null }).map((g) => g.game.id)).toEqual(['a', 'c'])
  })

  it('種類・大会（その年度の大会だけ）', () => {
    const f = { season: 2026, seasonStartMonth: 1 }
    expect(filterGames(games, { ...f, gameType: '練習試合', tournament: null }).map((g) => g.game.id)).toEqual(['a'])
    expect(tournamentsOf(games, f)).toEqual(['春季大会'])
    expect(filterGames(games, { ...f, gameType: null, tournament: '春季大会' }).map((g) => g.game.id)).toEqual(['b'])
    expect(filterGames(games, { season: null, seasonStartMonth: 1, gameType: null, tournament: null })).toHaveLength(3)
  })

  it('表示の形', () => {
    expect([formatRate(1 / 3), formatRate(1), formatRate(null)]).toEqual(['.333', '1.000', '-'])
  })
})

describe('計算ツール（/tools）とチームの成績の結果が一致する', () => {
  // 打撃: いろいろな結果を混ぜた試合を集計し、その合計をツールに入れる
  const results: PaResult[] = [
    '単打', '二塁打', '四球', '犠飛', '三塁打', '死球', '本塁打', '敬遠', '犠打',
    'ゴロ', 'フライ', '単打', '失策出塁', '空振り三振', '二塁打', '本塁打', '野選', '見逃し三振',
    '単打', '四球', 'ライナー', '単打', '死球', '三塁打', 'ゴロ', '犠飛', '単打', 'ファウルフライ',
  ]
  const g = makeGame({ id: 'tool', opponent_innings: [0, 0, 0, 0, 0, 0, 0] }, lineupFor('tool'), results)
  const { batting } = computeStats([g], 7)

  it.each(batting.map((b) => [b.playerId, b] as const))('打率・出塁率・長打率・OPS（選手 %s）', (_, b) => {
    const s = (n: number) => String(n)
    const all = { h: s(b.h), doubles: s(b.doubles), triples: s(b.triples), hr: s(b.hr), ab: s(b.ab), bb: s(b.bb), hbp: s(b.hbp), sf: s(b.sf) }
    const cases: [StatToolId, number | null][] = [
      ['batting-average', b.avg],
      ['on-base', b.obp],
      ['slugging', b.slg],
      ['ops', b.ops],
    ]
    for (const [id, expected] of cases) {
      const r = computeTool(id, all)
      expect(r.kind).toBe('ok')
      if (r.kind !== 'ok') continue
      expect(r.value).toBe(expected)
      expect(r.text).toBe(formatRate(expected))
    }
  })

  it('打撃の合計（チーム全体）でも一致し、四死球・犠飛・長打を含む', () => {
    const t = batting.reduce(
      (a, b) => ({ h: a.h + b.h, doubles: a.doubles + b.doubles, triples: a.triples + b.triples, hr: a.hr + b.hr, ab: a.ab + b.ab, bb: a.bb + b.bb, hbp: a.hbp + b.hbp, sf: a.sf + b.sf, tb: a.tb + b.tb }),
      { h: 0, doubles: 0, triples: 0, hr: 0, ab: 0, bb: 0, hbp: 0, sf: 0, tb: 0 }
    )
    expect(t).toMatchObject({ h: 11, doubles: 2, triples: 2, hr: 2, bb: 3, hbp: 2, sf: 2 })
    const input = Object.fromEntries(Object.entries(t).map(([k, n]) => [k, String(n)]))
    const slg = computeTool('slugging', input)
    expect(slg.kind === 'ok' && slg.value).toBe(t.tb / t.ab)
  })

  it('防御率（7回・9回）・WHIP（合計モードと1打席ずつモード）', () => {
    const s = makeGame({ id: 'tp', opponent_innings: [0, 3, 0, 0, 0, 1] }, lineupFor('tp'), K3, {
      summaries: [
        { lineup_id: 'tp-A', order_no: 1, outs: 16, bf: 24, h: 7, r: 4, er: 3, bb: 4, hbp: 1, so: 5, hr: 1 },
        { lineup_id: 'tp-B', order_no: 2, outs: 2, bf: 3, h: 1, r: 0, er: 0, bb: 1, hbp: 0, so: 1, hr: 0 },
      ],
    })
    // 相手も1打席ずつ: 単打・四球・本塁打（自責3）のあと3アウト
    const d = makeGame({ id: 'tp2', batting_first: false, defense_mode: 'detailed', scheduled_innings: 1 }, lineupFor('tp2'), ['単打', '四球', '本塁打', ...K3])
    for (const innings of [7, 9] as const) {
      for (const p of computeStats([s, d], innings).pitching) {
        const input = { er: String(p.er), ip: String(Math.floor(p.outs / 3)) + (p.outs % 3 ? `回${p.outs % 3}/3` : ''), ph: String(p.h), pbb: String(p.bb) }
        const era = computeTool('era', input, innings)
        const whip = computeTool('whip', input)
        expect(era.kind === 'ok' && era.value).toBe(p.era)
        expect(era.kind === 'ok' && era.text).toBe(formatEra(p.era))
        expect(whip.kind === 'ok' && whip.value).toBe(p.whip)
      }
    }
    const a = computeStats([s, d], 7).pitching.find((p) => p.playerId === 'A')!
    // 16＋3 アウト ＝ 6回1/3、自責 3＋3、被安打 7＋2、与四球 4＋1
    expect(a).toMatchObject({ outs: 19, er: 6, h: 9, bb: 5 })
    expect(formatEra(a.era)).toBe('6.63')
    expect(formatEra(a.whip)).toBe('2.21')
  })
})
