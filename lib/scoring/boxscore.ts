// スコアページの集計（スコアボード・打撃・投手）。記録から計算するだけの純粋な関数
import type { LineupRow } from '../lineup'
import { plateNotation } from './notation'
import { computePitchingLines } from './pitching'
import { computeGameState, fielderAt, groupPlays, halfDone, type ScoringGame } from './state'
import type { PaResult, PlateAppearance, RunnerEvent } from './types'

export interface SummaryLine {
  lineup_id: string
  order_no: number
  outs: number
  bf: number
  h: number
  r: number
  er: number
  bb: number
  hbp: number
  so: number
  hr: number
}

export interface Totals {
  r: number
  h: number
  e: number
}

export interface LineScore {
  innings: number
  // 回ごとの表示（'' は未実施、'x' は後攻が勝って行わなかった裏、'2x' はサヨナラ）
  top: string[]
  bottom: string[]
  topTotals: Totals
  bottomTotals: Totals
  // 自チームが先攻か
  ourIsTop: boolean
}

export interface PlateCell {
  id: string
  seq: number
  inning: number
  label: string
}

export interface BattingLine {
  key: string
  slot: number | null
  // 自チームは出場の行、相手は打順番号
  lineupId: string | null
  opponentSlot: number | null
  // 交代で出た人（字下げで表示）
  sub: boolean
  entryLabel: string | null
  ab: number
  h: number
  rbi: number
  r: number
  so: number
  bb: number
  sb: number
  e: number
  plates: PlateCell[]
}

export interface PitchingRow {
  lineupId: string
  outs: number
  bf: number
  h: number
  hr: number
  so: number
  bb: number
  hbp: number
  r: number
  er: number
}

export interface BoxScore {
  line: LineScore
  ourBatting: BattingLine[]
  // 守備を「相手も1打席ずつ」で記録した試合だけ
  opponentBatting: BattingLine[] | null
  pitching: PitchingRow[]
}

const HITS: PaResult[] = ['単打', '二塁打', '三塁打', '本塁打']
const NO_AT_BAT: PaResult[] = ['四球', '敬遠', '死球', '犠打', '犠飛', '打撃妨害', '走塁妨害']
const STRIKEOUTS: PaResult[] = ['空振り三振', '見逃し三振', '振り逃げ']
const WALKS: PaResult[] = ['四球', '敬遠']

function rowOrder(a: LineupRow, b: LineupRow) {
  return (a.entered_at ?? 0) - (b.entered_at ?? 0) || a.created_at.localeCompare(b.created_at)
}

// その走者の動きが起きたときの打席の通し番号（打席の間のプレーなら、次の打席）
function seqAtEvent(pas: PlateAppearance[], events: RunnerEvent[], e: RunnerEvent) {
  if (e.plate_appearance_id) return pas.find((p) => p.id === e.plate_appearance_id)?.seq ?? 0
  const firstEventSeq = new Map<string, number>()
  for (const ev of events) {
    if (!ev.plate_appearance_id) continue
    const cur = firstEventSeq.get(ev.plate_appearance_id)
    if (cur === undefined || ev.seq < cur) firstEventSeq.set(ev.plate_appearance_id, ev.seq)
  }
  const later = pas.filter((p) => (firstEventSeq.get(p.id) ?? Infinity) > e.seq).sort((a, b) => a.seq - b.seq)[0]
  return later?.seq ?? pas.reduce((m, p) => Math.max(m, p.seq), 0) + 1
}

// 失策の数（打席の失策出塁と、打席の間の失策のプレー）。isOffense: true なら相手の失策
function errorCount(pas: PlateAppearance[], events: RunnerEvent[], isOffense: boolean) {
  const plate = pas.filter((p) => p.is_offense === isOffense && p.result === '失策出塁').length
  const between = groupPlays(events.filter((e) => e.is_offense === isOffense && !e.plate_appearance_id).sort((a, b) => a.seq - b.seq)).filter((g) =>
    g.some((e) => e.reason === '失策')
  ).length
  return plate + between
}

// 自チームの守備の失策を、その時その守備位置にいた選手に付ける（出場の行の id ごとの数）
export function errorsByFielder(rows: LineupRow[], pas: PlateAppearance[], events: RunnerEvent[]): Map<string, number> {
  const out = new Map<string, number>()
  const add = (pos: number | null, seq: number) => {
    if (!pos) return
    const f = fielderAt(rows, String(pos), seq)
    if (f) out.set(f.id, (out.get(f.id) ?? 0) + 1)
  }
  for (const p of pas) {
    if (p.is_offense || p.result !== '失策出塁') continue
    const last = p.fielders?.match(/[1-9](?!.*[1-9])/)?.[0]
    add(last ? Number(last) : null, p.seq)
  }
  const plays = groupPlays(events.filter((e) => !e.is_offense && !e.plate_appearance_id).sort((a, b) => a.seq - b.seq))
  for (const play of plays) {
    const err = play.find((e) => e.reason === '失策' && e.error_position)
    if (err) add(err.error_position ?? null, seqAtEvent(pas, events, err))
  }
  return out
}

export function computeBoxScore(input: {
  game: ScoringGame
  rows: LineupRow[]
  pas: PlateAppearance[]
  events: RunnerEvent[]
  summaries: SummaryLine[]
}): BoxScore {
  const { game, rows, pas, events, summaries } = input
  const state = computeGameState(game, rows, pas, events)

  // ---- スコアボード ----
  const lastInning = Math.max(
    game.scheduled_innings,
    ...pas.map((p) => p.inning),
    ...events.map((e) => e.inning),
    game.opponent_innings.reduce<number>((m, v, i) => (v != null ? i + 1 : m), 0)
  )
  const runsIn = (inning: number, isOffense: boolean) => {
    if (!isOffense && game.defense_mode === 'summary') return game.opponent_innings[inning - 1] ?? 0
    return events.filter((e) => e.inning === inning && e.is_offense === isOffense && e.to_base === 'H').length
  }
  const played = (inning: number, isOffense: boolean) =>
    halfDone(game, events, inning, isOffense) ||
    pas.some((p) => p.inning === inning && p.is_offense === isOffense) ||
    events.some((e) => e.inning === inning && e.is_offense === isOffense)
  const top: string[] = []
  const bottom: string[] = []
  // 予定の回より前に終わった試合は、行わなかった回を空欄のまま残す
  for (let i = 1; i <= lastInning; i++) {
    const topOffense = game.batting_first
    top.push(played(i, topOffense) ? String(runsIn(i, topOffense)) : '')
    bottom.push(played(i, !topOffense) ? String(runsIn(i, !topOffense)) : '')
  }
  if (state.over?.reason === 'not_needed') bottom[state.inning - 1] = 'x'
  if (state.over?.reason === 'walkoff') bottom[state.inning - 1] = `${bottom[state.inning - 1] || runsIn(state.inning, !game.batting_first)}x`

  const ourHits = pas.filter((p) => p.is_offense && HITS.includes(p.result)).length
  const oppHits =
    game.defense_mode === 'summary' ? summaries.reduce((s, l) => s + l.h, 0) : pas.filter((p) => !p.is_offense && HITS.includes(p.result)).length
  const ourTotals: Totals = { r: state.score.our, h: ourHits, e: errorCount(pas, events, false) }
  const oppTotals: Totals = { r: state.score.opponent, h: oppHits, e: errorCount(pas, events, true) }

  const line: LineScore = {
    innings: top.length,
    top,
    bottom,
    topTotals: game.batting_first ? ourTotals : oppTotals,
    bottomTotals: game.batting_first ? oppTotals : ourTotals,
    ourIsTop: game.batting_first,
  }

  // ---- 打撃 ----
  const errors = errorsByFielder(rows, pas, events)
  const statLine = (plates: PlateAppearance[], runs: number, sb: number, e: number) => ({
    ab: plates.filter((p) => !NO_AT_BAT.includes(p.result)).length,
    h: plates.filter((p) => HITS.includes(p.result)).length,
    rbi: plates.reduce((s, p) => s + p.rbi, 0),
    r: runs,
    so: plates.filter((p) => STRIKEOUTS.includes(p.result)).length,
    bb: plates.filter((p) => WALKS.includes(p.result)).length,
    sb,
    e,
    plates: plates
      .sort((a, b) => a.seq - b.seq)
      .map((p) => ({ id: p.id, seq: p.seq, inning: p.inning, label: plateNotation(p) })),
  })

  const slotMax = Math.max(game.lineup_size, ...rows.map((r) => r.batting_slot ?? 0))
  const ourBatting: BattingLine[] = []
  for (let slot = 1; slot <= slotMax; slot++) {
    const inSlot = rows.filter((r) => r.batting_slot === slot).sort(rowOrder)
    // 同じ人の守備位置の変更（守備の行）は、別の行にしない
    const seen = new Set<string>()
    for (const r of inSlot) {
      const person = r.player_id ?? r.guest_name ?? r.id
      const plates = pas.filter((p) => p.is_offense && p.batter_lineup_id === r.id)
      const runs = events.filter((e) => e.is_offense && e.to_base === 'H' && e.runner_lineup_id === r.id).length
      const sb = events.filter((e) => e.is_offense && e.reason === '盗塁' && e.to_base !== 'OUT' && e.runner_lineup_id === r.id).length
      const errs = errors.get(r.id) ?? 0
      if (seen.has(person) && r.entry_type === '守備') {
        // 同じ人の行にまとめる
        const prev = ourBatting.find((l) => l.slot === slot && rows.find((x) => x.id === l.lineupId && (x.player_id ?? x.guest_name ?? x.id) === person))
        if (prev) {
          const merged = statLine(
            [...pas.filter((p) => p.is_offense && (p.batter_lineup_id === prev.lineupId || p.batter_lineup_id === r.id))],
            prev.r + runs,
            prev.sb + sb,
            prev.e + errs
          )
          Object.assign(prev, merged)
          continue
        }
      }
      seen.add(person)
      ourBatting.push({
        key: r.id,
        slot,
        lineupId: r.id,
        opponentSlot: null,
        sub: r.entry_type !== '先発',
        entryLabel: r.entry_type === '先発' ? null : r.entry_type === '守備' ? (r.position === '1' ? '投手交代' : '守備') : r.entry_type,
        ...statLine(plates, runs, sb, errs),
      })
    }
  }

  let opponentBatting: BattingLine[] | null = null
  if (game.defense_mode === 'detailed') {
    const size = Math.max(9, game.opponent_lineup_size ?? 0, ...pas.map((p) => p.opponent_batting_slot ?? 0))
    opponentBatting = []
    for (let slot = 1; slot <= size; slot++) {
      const plates = pas.filter((p) => !p.is_offense && p.opponent_batting_slot === slot)
      const runs = events.filter((e) => !e.is_offense && e.to_base === 'H' && e.opponent_slot === slot).length
      const sb = events.filter((e) => !e.is_offense && e.reason === '盗塁' && e.to_base !== 'OUT' && e.opponent_slot === slot).length
      opponentBatting.push({ key: `opp-${slot}`, slot, lineupId: null, opponentSlot: slot, sub: false, entryLabel: null, ...statLine(plates, runs, sb, 0) })
    }
  }

  // ---- 投手 ----
  const pitching: PitchingRow[] =
    game.defense_mode === 'detailed'
      ? computePitchingLines(pas, events).map((l) => ({ lineupId: l.lineupId, outs: l.outs, bf: l.bf, h: l.h, hr: l.hr, so: l.so, bb: l.bb, hbp: l.hbp, r: l.r, er: l.er }))
      : [...summaries]
          .sort((a, b) => a.order_no - b.order_no)
          .map((s) => ({ lineupId: s.lineup_id, outs: s.outs, bf: s.bf, h: s.h, hr: s.hr, so: s.so, bb: s.bb, hbp: s.hbp, r: s.r, er: s.er }))

  return { line, ourBatting, opponentBatting, pitching }
}
