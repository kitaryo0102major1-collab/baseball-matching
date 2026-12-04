// 守備の回の得点が自責点かの予想。失策・捕逸・妨害が絡んだ得点は「自責なし」と予想する（画面で直せる）
//
// 「絡んだ」とみなすのは次のとき（簡易な判定。違えば画面で直す）
// - 失策・妨害で出塁した打者（打者の動きの理由が 失策・妨害）
// - 打席の間に、失策・捕逸で進んだ走者
// - 捕逸で進んだ走者
// - その得点の動きそのものの理由が 失策・捕逸・妨害
// 失策出塁の打席で押し出されて進んだ走者は含めない（失策がなくても進めたことが多いため）
import type { Bases, Move, RunnerEvent, RunnerReason } from './types'

const UNEARNED_REASONS: RunnerReason[] = ['失策', '捕逸', '妨害']

function taints(fromBatter: boolean, betweenPlay: boolean, reason: RunnerReason) {
  if (reason === '捕逸') return true
  if (!UNEARNED_REASONS.includes(reason)) return false
  return fromBatter || betweenPlay
}

// その回で、失策・捕逸・妨害が絡んで塁に出た・進んだ相手の走者（打順番号）
export function taintedRunners(events: RunnerEvent[], inning: number): Set<number> {
  const tainted = new Set<number>()
  for (const e of events) {
    if (e.inning !== inning || e.is_offense || e.opponent_slot === null) continue
    if (taints(e.from_base === 'B', !e.plate_appearance_id, e.reason)) tainted.add(e.opponent_slot)
  }
  return tainted
}

// 得点（H）の動きに earned を付ける。ほかの動きはそのまま。
// batterSlot は打席の打者（打席の間のプレーなら null）
export function withEarned(
  moves: Move[],
  bases: Bases,
  batterSlot: number | null,
  events: RunnerEvent[],
  inning: number
): Move[] {
  const betweenPlay = batterSlot === null
  const tainted = taintedRunners(events, inning)
  // 同じプレーで絡んだ走者も含める（例: 失策出塁の打者が同じ打席で生還）
  for (const m of moves) {
    const slot = m.from === 'B' ? batterSlot : bases[m.from]?.opponentSlot ?? null
    if (slot !== null && taints(m.from === 'B', betweenPlay, m.reason)) tainted.add(slot)
  }
  return moves.map((m) => {
    if (m.to !== 'H') return m
    const slot = m.from === 'B' ? batterSlot : bases[m.from]?.opponentSlot ?? null
    return { ...m, earned: !(UNEARNED_REASONS.includes(m.reason) || (slot !== null && tainted.has(slot))) }
  })
}
