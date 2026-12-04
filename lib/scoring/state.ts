// 打席と走者の動きの記録から、今の試合の状態を計算する（純粋な関数。画面・保存とは独立）
import type { LineupRow } from '../lineup'
import type { Base, Bases, Move, PlateAppearance, Runner, RunnerEvent } from './types'
import { EMPTY_BASES } from './types'

export type EndReason = '通常' | '時間切れ' | 'コールド' | '没収'

export interface ScoringGame {
  batting_first: boolean
  lineup_size: number
  defense_mode: 'summary' | 'detailed'
  // 相手の回ごとの得点（守備を「投手ごとの合計」で記録する試合）。入っている回は終わり
  opponent_innings: (number | null)[]
  // 予定イニング（延長すると増やす）
  scheduled_innings: number
  // 時間切れ・コールド・没収で終えた試合
  end_reason?: EndReason
  // 相手の打順の人数（名前を入れた数。最低9）
  opponent_lineup_size?: number
}

export interface GameOver {
  // regulation: 予定の回が終わった、walkoff: 最終回以降の裏で後攻が勝ち越した、
  // not_needed: 後攻がリードしていて最終回の裏が不要、manual: 時間切れ・コールドなど
  reason: 'regulation' | 'walkoff' | 'not_needed' | 'manual'
  tied: boolean
}

export interface GameState {
  inning: number
  // 自チームの攻撃中か
  isOffense: boolean
  // 表か（先攻の攻撃が表）
  top: boolean
  outs: number
  bases: Bases
  score: { our: number; opponent: number }
  // 守備の回で、相手の得点を回ごとにまとめて入れる（守備の記録方式が「投手ごとの合計」）
  defensePending: boolean
  // 試合が終わっていれば、その理由
  over: GameOver | null
  // 次の打席・走者の動きの通し番号
  nextSeq: number
  nextEventSeq: number
  // 攻撃中の次の打者
  battingSlot: number | null
  batter: LineupRow | null
  // 守備（相手も1打席ずつ）の次の相手の打順と、自チームの今の投手
  opponentSlot: number | null
  pitcher: LineupRow | null
}

const BASES: Base[] = ['1', '2', '3']
const MANUAL_END: EndReason[] = ['時間切れ', 'コールド', '没収']
// 試合が延々と続かないように、数える回の上限（DB の check 制約と同じ）
const MAX_INNINGS = 30

function eventsOfHalf(events: RunnerEvent[], inning: number, isOffense: boolean) {
  return events.filter((e) => e.inning === inning && e.is_offense === isOffense).sort((a, b) => a.seq - b.seq)
}

export function halfOuts(events: RunnerEvent[], inning: number, isOffense: boolean) {
  return eventsOfHalf(events, inning, isOffense).filter((e) => e.to_base === 'OUT').length
}

// 同じプレーの動きはまとめて適用する（先の走者が動く前に後ろの走者が同じ塁へ来ても上書きしない）
export function applyMoves(bases: Bases, moves: (Move & { runner: Runner })[]): Bases {
  const next: Bases = { ...bases }
  for (const m of moves) if (m.from !== 'B') next[m.from] = null
  for (const m of moves) if (m.to === '1' || m.to === '2' || m.to === '3') next[m.to] = m.runner
  return next
}

export function runnerOf(e: RunnerEvent): Runner {
  return { lineupId: e.runner_lineup_id, opponentSlot: e.opponent_slot }
}

// その回の走者の動きを、1つのプレーずつに分ける（同じ打席の行、または同じ seq の打席の間の行）
export function groupPlays(list: RunnerEvent[]): RunnerEvent[][] {
  const groups: RunnerEvent[][] = []
  let i = 0
  while (i < list.length) {
    const paId = list[i].plate_appearance_id
    const seq = list[i].seq
    let j = i + 1
    while (j < list.length && (paId ? list[j].plate_appearance_id === paId : !list[j].plate_appearance_id && list[j].seq === seq)) j++
    groups.push(list.slice(i, j))
    i = j
  }
  return groups
}

// その回の塁上。3アウトになっていれば空
export function halfBases(events: RunnerEvent[], inning: number, isOffense: boolean): Bases {
  const list = eventsOfHalf(events, inning, isOffense)
  if (list.filter((e) => e.to_base === 'OUT').length >= 3) return { ...EMPTY_BASES }
  let bases: Bases = { ...EMPTY_BASES }
  for (const play of groupPlays(list)) {
    bases = applyMoves(
      bases,
      play.map((e) => ({ from: e.from_base, to: e.to_base, reason: e.reason, runner: runnerOf(e) }))
    )
  }
  return bases
}

export function basesMask(bases: Bases) {
  return (bases['1'] ? 1 : 0) + (bases['2'] ? 2 : 0) + (bases['3'] ? 4 : 0)
}

function rowOrder(a: LineupRow, b: LineupRow) {
  return (a.entered_at ?? 0) - (b.entered_at ?? 0) || a.created_at.localeCompare(b.created_at)
}

// その打順で、seq 番目の打席に立つ人（交代は entered_at から反映。臨時代打はその打席だけ）
export function batterAt(rows: LineupRow[], slot: number, seq: number): LineupRow | null {
  const inSlot = rows.filter((r) => r.batting_slot === slot).sort(rowOrder)
  const pinch = inSlot.filter((r) => r.entry_type === '臨時代打' && r.entered_at === seq)
  if (pinch.length) return pinch[pinch.length - 1]
  const regular = inSlot.filter((r) => r.entry_type !== '臨時代打' && r.entry_type !== '臨時代走' && (r.entered_at ?? 0) <= seq)
  return regular[regular.length - 1] ?? null
}

// seq 番目の打席のときに、その守備位置にいる自チームの選手（打順の外の投手を含む）
export function fielderAt(rows: LineupRow[], position: string, seq: number): LineupRow | null {
  const slots = [...new Set(rows.map((r) => r.batting_slot))]
  let found: LineupRow | null = null
  for (const slot of slots) {
    const current = rows
      .filter((r) => r.batting_slot === slot && r.entry_type !== '臨時代打' && r.entry_type !== '臨時代走' && (r.entered_at ?? 0) <= seq)
      .sort(rowOrder)
      .pop()
    if (current?.position === position && (!found || rowOrder(found, current) < 0)) found = current
  }
  return found
}

// 塁上の走者に代走・臨時代走が出ていれば、その人に置き換える。
// 代走の行は、その走者が塁に出た打席より後（entered_at が大きい）で、次の打席までに出たものだけを使う
export function substituteRunners(bases: Bases, rows: LineupRow[], pas: PlateAppearance[], nextSeq: number): Bases {
  const next: Bases = { ...bases }
  for (const b of BASES) {
    const runner = next[b]
    if (!runner?.lineupId) continue
    const row = rows.find((r) => r.id === runner.lineupId)
    if (!row || row.batting_slot === null) continue
    const reachedSeq = pas
      .filter((p) => p.is_offense && rows.find((r) => r.id === p.batter_lineup_id)?.batting_slot === row.batting_slot)
      .reduce((m, p) => Math.max(m, p.seq), 0)
    const sub = rows
      .filter(
        (r) =>
          r.batting_slot === row.batting_slot &&
          (r.entry_type === '代走' || r.entry_type === '臨時代走') &&
          r.entered_at !== null &&
          r.entered_at > reachedSeq &&
          r.entered_at <= nextSeq
      )
      .sort(rowOrder)
      .pop()
    if (sub) next[b] = { lineupId: sub.id, opponentSlot: null }
  }
  return next
}

export function slotCount(game: Pick<ScoringGame, 'lineup_size'>, rows: LineupRow[]) {
  return Math.max(game.lineup_size, ...rows.map((r) => r.batting_slot ?? 0))
}

// 自チームの次の打順。前の打者の次（最後の打順の次は1番）
export function nextBattingSlot(game: Pick<ScoringGame, 'lineup_size'>, rows: LineupRow[], pas: PlateAppearance[]) {
  const offense = pas.filter((p) => p.is_offense).sort((a, b) => a.seq - b.seq)
  const last = offense[offense.length - 1]
  if (!last) return 1
  const slot = rows.find((r) => r.id === last.batter_lineup_id)?.batting_slot
  if (!slot) return 1
  return (slot % slotCount(game, rows)) + 1
}

// 相手の次の打順（相手の打順の人数は、名前を入れた数と記録した打順の大きい方。最低9）
export function nextOpponentSlot(game: Pick<ScoringGame, 'opponent_lineup_size'>, pas: PlateAppearance[]) {
  const defense = pas.filter((p) => !p.is_offense).sort((a, b) => a.seq - b.seq)
  const last = defense[defense.length - 1]
  if (!last?.opponent_batting_slot) return 1
  const size = Math.max(9, game.opponent_lineup_size ?? 0, ...defense.map((p) => p.opponent_batting_slot ?? 0))
  return (last.opponent_batting_slot % size) + 1
}

export function computeScore(game: Pick<ScoringGame, 'defense_mode' | 'opponent_innings'>, events: RunnerEvent[]) {
  const our = events.filter((e) => e.is_offense && e.to_base === 'H').length
  const opponent =
    game.defense_mode === 'summary'
      ? game.opponent_innings.reduce<number>((s, v) => s + (v ?? 0), 0)
      : events.filter((e) => !e.is_offense && e.to_base === 'H').length
  return { our, opponent }
}

export function isTop(game: Pick<ScoringGame, 'batting_first'>, isOffense: boolean) {
  return isOffense === game.batting_first
}

// その回が終わっているか。攻撃と「相手も1打席ずつ」の守備は3アウト、「投手ごとの合計」の守備は相手の得点を入れたら
export function halfDone(game: ScoringGame, events: RunnerEvent[], inning: number, isOffense: boolean) {
  if (!isOffense && game.defense_mode === 'summary') return game.opponent_innings[inning - 1] != null
  return halfOuts(events, inning, isOffense) >= 3
}

function halfHasRecords(pas: PlateAppearance[], events: RunnerEvent[], inning: number, isOffense: boolean) {
  return pas.some((p) => p.inning === inning && p.is_offense === isOffense) || events.some((e) => e.inning === inning && e.is_offense === isOffense)
}

// 試合が終わったか。今の回（inning, top）と得点から決める
export function gameOver(
  game: ScoringGame,
  inning: number,
  top: boolean,
  score: { our: number; opponent: number },
  currentHalfStarted: boolean
): GameOver | null {
  const [topScore, bottomScore] = game.batting_first ? [score.our, score.opponent] : [score.opponent, score.our]
  const tied = topScore === bottomScore
  if (game.end_reason && MANUAL_END.includes(game.end_reason)) return { reason: 'manual', tied }
  // 予定の回の裏まで終わった（同点なら「延長する」で予定イニングを増やして続ける）
  if (top && inning - 1 >= game.scheduled_innings) return { reason: 'regulation', tied }
  // 最終回以降の裏: 後攻がリードしていれば、始まる前なら裏は不要、途中ならサヨナラ
  if (!top && inning >= game.scheduled_innings && bottomScore > topScore) {
    return { reason: currentHalfStarted ? 'walkoff' : 'not_needed', tied: false }
  }
  return null
}

export function computeGameState(
  game: ScoringGame,
  rows: LineupRow[],
  pas: PlateAppearance[],
  events: RunnerEvent[]
): GameState {
  const nextSeq = pas.reduce((m, p) => Math.max(m, p.seq), 0) + 1
  const nextEventSeq = events.reduce((m, e) => Math.max(m, e.seq), 0) + 1
  const score = computeScore(game, events)

  // 1回表から順に、終わっていない最初の回を探す
  let inning = 1
  let top = true
  for (let k = 0; k < MAX_INNINGS * 2; k++) {
    inning = Math.floor(k / 2) + 1
    top = k % 2 === 0
    const isOffense = top === game.batting_first
    if (!halfDone(game, events, inning, isOffense)) break
  }
  const isOffense = top === game.batting_first
  const started = halfHasRecords(pas, events, inning, isOffense)
  const over = gameOver(game, inning, top, score, started)

  const base = {
    inning,
    isOffense,
    top,
    outs: over && !started ? 0 : halfOuts(events, inning, isOffense),
    score,
    over,
    nextSeq,
    nextEventSeq,
  }

  if (isOffense) {
    const slot = nextBattingSlot(game, rows, pas)
    return {
      ...base,
      bases: substituteRunners(halfBases(events, inning, true), rows, pas, nextSeq),
      defensePending: false,
      battingSlot: slot,
      batter: batterAt(rows, slot, nextSeq),
      opponentSlot: null,
      pitcher: fielderAt(rows, '1', nextSeq),
    }
  }
  return {
    ...base,
    bases: halfBases(events, inning, false),
    defensePending: game.defense_mode === 'summary',
    battingSlot: null,
    batter: null,
    opponentSlot: game.defense_mode === 'detailed' ? nextOpponentSlot(game, pas) : null,
    pitcher: fielderAt(rows, '1', nextSeq),
  }
}

export { BASES }
