// 投手成績。「相手も1打席ずつ」の試合は打席の記録から計算する（「投手ごとの合計」は手で入れる pitching_summaries）
import type { LineupRow } from '../lineup'
import { groupPlays } from './state'
import type { PaResult, PlateAppearance, RunnerEvent } from './types'

export interface PitchingLine {
  lineupId: string
  // 投球回はアウト数（5 1/3 回 = 16）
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

const HITS: PaResult[] = ['単打', '二塁打', '三塁打', '本塁打']
const WALKS: PaResult[] = ['四球', '敬遠']
const STRIKEOUTS: PaResult[] = ['空振り三振', '見逃し三振', '振り逃げ']

function emptyLine(lineupId: string): PitchingLine {
  return { lineupId, outs: 0, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 }
}

// 「5 1/3」
export function inningsLabel(outs: number) {
  const whole = Math.floor(outs / 3)
  const rest = outs % 3
  return rest === 0 ? `${whole}` : whole === 0 ? `${rest}/3` : `${whole} ${rest}/3`
}

// 打席の記録から投手ごとの成績を出す。並びは登板順。
// アウトはその時に投げていた投手、失点はその走者を塁に出した投手（責任投手）に付ける
export function computePitchingLines(pas: PlateAppearance[], events: RunnerEvent[]): PitchingLine[] {
  return walkDefense(pas, events).lines
}

// 守備の得点（runner_events の id）ごとの責任投手（出場の行の id）
export function runOwners(pas: PlateAppearance[], events: RunnerEvent[]): Map<string, string> {
  return walkDefense(pas, events).owners
}

// 「投手の交代のタイミング」: その投手が最初に相手の打席に立ち向かった打席の seq
export function pitcherFirstSeq(pas: PlateAppearance[]): Map<string, number> {
  const first = new Map<string, number>()
  for (const p of [...pas].filter((p) => !p.is_offense && p.pitcher_lineup_id).sort((a, b) => a.seq - b.seq)) {
    if (!first.has(p.pitcher_lineup_id!)) first.set(p.pitcher_lineup_id!, p.seq)
  }
  return first
}

function walkDefense(pas: PlateAppearance[], events: RunnerEvent[]) {
  const owners = new Map<string, string>()
  const defensePas = pas.filter((p) => !p.is_offense && p.pitcher_lineup_id).sort((a, b) => a.seq - b.seq)
  const paById = new Map(defensePas.map((p) => [p.id, p]))
  const lines = new Map<string, PitchingLine>()
  const line = (id: string) => {
    if (!lines.has(id)) lines.set(id, emptyLine(id))
    return lines.get(id)!
  }

  for (const pa of defensePas) {
    const l = line(pa.pitcher_lineup_id!)
    l.bf++
    if (HITS.includes(pa.result)) l.h++
    if (pa.result === '本塁打') l.hr++
    if (WALKS.includes(pa.result)) l.bb++
    if (pa.result === '死球') l.hbp++
    if (STRIKEOUTS.includes(pa.result)) l.so++
  }

  const innings = [...new Set(events.filter((e) => !e.is_offense).map((e) => e.inning))].sort((a, b) => a - b)
  for (const inning of innings) {
    const list = events.filter((e) => !e.is_offense && e.inning === inning).sort((a, b) => a.seq - b.seq)
    const plays = groupPlays(list)
    // 打席の間のプレーで投げていた投手: 直前の打席の投手（回の最初なら、その回の最初の打席の投手）
    const firstPitcher = plays.map((p) => p[0].plate_appearance_id && paById.get(p[0].plate_appearance_id)?.pitcher_lineup_id).find(Boolean) ?? null
    let current: string | null = firstPitcher
    // 走者（相手の打順）ごとの責任投手
    const responsible = new Map<number, string>()
    for (const play of plays) {
      const pa = play[0].plate_appearance_id ? paById.get(play[0].plate_appearance_id) : undefined
      if (pa?.pitcher_lineup_id) current = pa.pitcher_lineup_id
      if (!current) continue
      for (const e of play) {
        const slot = e.opponent_slot
        if (e.from_base === 'B' && slot !== null) responsible.set(slot, current)
        if (e.to_base === 'OUT') line(current).outs++
        if (e.to_base === 'H') {
          const owner = (slot !== null && responsible.get(slot)) || current
          owners.set(e.id, owner)
          line(owner).r++
          if (e.earned !== false) line(owner).er++
        }
        if ((e.to_base === 'H' || e.to_base === 'OUT') && slot !== null) responsible.delete(slot)
      }
    }
  }

  // 登板順（最初に打席に立ち向かった順）
  const order: string[] = []
  for (const pa of defensePas) if (!order.includes(pa.pitcher_lineup_id!)) order.push(pa.pitcher_lineup_id!)
  for (const id of lines.keys()) if (!order.includes(id)) order.push(id)
  return { lines: order.map((id) => lines.get(id)!), owners }
}

// 投手として出た人（登板順）。守備位置1の先発・投手交代の行
export function pitchersInOrder(rows: LineupRow[]): LineupRow[] {
  const seen = new Set<string>()
  return rows
    .filter((r) => r.position === '1' && r.entry_type !== '臨時代走' && r.entry_type !== '臨時代打')
    .sort((a, b) => (a.entered_at ?? 0) - (b.entered_at ?? 0) || a.created_at.localeCompare(b.created_at))
    .filter((r) => {
      const key = r.player_id ?? r.guest_name ?? r.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}
