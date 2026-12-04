// あとから打席を修正・削除・挿入する。変えたあとは、それ以降の記録を順に読み直して整える（reconcile）
//
// 整えるもの: 打席の通し番号（seq）と走者の動きの通し番号、回（攻守が同じなら今の回に合わせる）、
// 塁状況（runners_before）、アウト数（outs_on_play）、走者が誰か（塁の上の人に付け替える）。
// 塁に誰もいなくなった走者の動きは消す（例: 単打を三振に直したら、その打者のあとの盗塁は消える）
import type { LineupRow } from '../lineup'
import { basesMask, computeGameState, groupPlays, halfBases, type GameState, type ScoringGame } from './state'
import type { PlateAppearance, RunnerEvent } from './types'

// 打席とその走者の動き、打席の間のプレーを、記録した順に並べる
function plays(pas: PlateAppearance[], events: RunnerEvent[]) {
  const sorted = [...events].sort((a, b) => a.seq - b.seq)
  const groups = groupPlays(sorted)
  const byPa = new Map<string, RunnerEvent[]>()
  const between: RunnerEvent[][] = []
  for (const g of groups) {
    if (g[0].plate_appearance_id) byPa.set(g[0].plate_appearance_id, [...(byPa.get(g[0].plate_appearance_id) ?? []), ...g])
    else between.push(g)
  }
  type Play = { kind: 'pa'; pa: PlateAppearance; events: RunnerEvent[]; key: number } | { kind: 'between'; events: RunnerEvent[]; key: number }
  const list: Play[] = []
  for (const pa of pas) {
    const evs = byPa.get(pa.id) ?? []
    list.push({ kind: 'pa', pa, events: evs, key: evs.length ? Math.min(...evs.map((e) => e.seq)) : pa.seq })
  }
  for (const g of between) list.push({ kind: 'between', events: g, key: g[0].seq })
  // 走者の動きの順で並べ、同じなら打席の順
  return list.sort((a, b) => a.key - b.key || (a.kind === 'pa' && b.kind === 'pa' ? a.pa.seq - b.pa.seq : 0))
}

export function reconcile(game: ScoringGame, rows: LineupRow[], pas: PlateAppearance[], events: RunnerEvent[]) {
  const outPas: PlateAppearance[] = []
  const outEvents: RunnerEvent[] = []
  let eventSeq = 1
  for (const play of plays(pas, events)) {
    const state = computeGameState(game, rows, outPas, outEvents)
    if (play.kind === 'pa') {
      const pa = play.pa
      const sameSide = state.isOffense === pa.is_offense
      const inning = sameSide ? state.inning : pa.inning
      const bases = sameSide ? state.bases : halfBases(outEvents, pa.inning, pa.is_offense)
      const fixedEvents: RunnerEvent[] = []
      for (const e of play.events) {
        let runnerLineup: string | null = null
        let runnerSlot: number | null = null
        if (e.from_base === 'B') {
          runnerLineup = pa.is_offense ? pa.batter_lineup_id : null
          runnerSlot = pa.is_offense ? null : pa.opponent_batting_slot
        } else {
          const r = bases[e.from_base]
          if (!r) continue
          runnerLineup = r.lineupId
          runnerSlot = r.opponentSlot
        }
        fixedEvents.push({ ...e, seq: eventSeq++, inning, is_offense: pa.is_offense, runner_lineup_id: runnerLineup, opponent_slot: runnerSlot })
      }
      outPas.push({
        ...pa,
        seq: outPas.length + 1,
        inning,
        runners_before: basesMask(bases),
        outs_on_play: fixedEvents.filter((e) => e.to_base === 'OUT').length,
      })
      outEvents.push(...fixedEvents)
    } else {
      const first = play.events[0]
      const sameSide = state.isOffense === first.is_offense
      const inning = sameSide ? state.inning : first.inning
      const bases = sameSide ? state.bases : halfBases(outEvents, first.inning, first.is_offense)
      const seq = eventSeq++
      const fixed: RunnerEvent[] = []
      for (const e of play.events) {
        if (e.from_base === 'B') continue
        const r = bases[e.from_base]
        if (!r) continue
        fixed.push({ ...e, seq, inning, runner_lineup_id: r.lineupId, opponent_slot: r.opponentSlot })
      }
      outEvents.push(...fixed)
    }
  }
  return { pas: outPas, events: outEvents }
}

// その打席の直前の状態（その打席より前の記録だけで計算）
export function stateBefore(game: ScoringGame, rows: LineupRow[], pas: PlateAppearance[], events: RunnerEvent[], paId: string): GameState {
  const target = pas.find((p) => p.id === paId)
  if (!target) return computeGameState(game, rows, pas, events)
  const firstEvent = Math.min(...events.filter((e) => e.plate_appearance_id === paId).map((e) => e.seq), Infinity)
  const cutoff = Number.isFinite(firstEvent) ? firstEvent : Infinity
  const beforePas = pas.filter((p) => p.seq < target.seq)
  const beforeEvents = events.filter((e) => e.seq < cutoff && e.plate_appearance_id !== paId && (!e.plate_appearance_id || beforePas.some((p) => p.id === e.plate_appearance_id)))
  return computeGameState(game, rows, beforePas, beforeEvents)
}

// 打席を入れ替える（同じ id のまま、結果・走者の動きを新しいものにする）
export function replacePlate(
  game: ScoringGame,
  rows: LineupRow[],
  pas: PlateAppearance[],
  events: RunnerEvent[],
  paId: string,
  next: { pa: PlateAppearance; events: RunnerEvent[] }
) {
  const old = pas.find((p) => p.id === paId)
  if (!old) return { pas, events }
  const firstEvent = Math.min(...events.filter((e) => e.plate_appearance_id === paId).map((e) => e.seq), old.seq)
  const pa = { ...next.pa, id: paId, seq: old.seq }
  // 元の打席の位置に置く（走者の動きの通し番号を元の最初の番号から少しずつずらす）
  const evs = next.events.map((e, i) => ({ ...e, plate_appearance_id: paId, seq: firstEvent + i / 100 }))
  return reconcile(game, rows, [...pas.filter((p) => p.id !== paId), pa], [...events.filter((e) => e.plate_appearance_id !== paId), ...evs])
}

export function deletePlate(game: ScoringGame, rows: LineupRow[], pas: PlateAppearance[], events: RunnerEvent[], paId: string) {
  return reconcile(
    game,
    rows,
    pas.filter((p) => p.id !== paId),
    events.filter((e) => e.plate_appearance_id !== paId)
  )
}

// その打席の前に、打席を1つ入れる
export function insertPlateBefore(
  game: ScoringGame,
  rows: LineupRow[],
  pas: PlateAppearance[],
  events: RunnerEvent[],
  beforePaId: string,
  next: { pa: PlateAppearance; events: RunnerEvent[] }
) {
  const target = pas.find((p) => p.id === beforePaId)
  if (!target) return { pas, events }
  const firstEvent = Math.min(...events.filter((e) => e.plate_appearance_id === beforePaId).map((e) => e.seq), Infinity)
  const base = Number.isFinite(firstEvent) ? firstEvent : target.seq
  const pa = { ...next.pa, seq: target.seq - 0.5 }
  const evs = next.events.map((e, i) => ({ ...e, plate_appearance_id: pa.id, seq: base - 0.5 + i / 100 }))
  return reconcile(game, rows, [...pas, pa], [...events, ...evs])
}
