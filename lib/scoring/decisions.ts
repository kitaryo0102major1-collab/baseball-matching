// 投手の勝・敗・S・H の候補を、得点経過から標準的なルールで出す（確定の画面で選び直せる）
//
// - 勝: 自チームが最後に勝ち越した（その後一度も追いつかれなかった）ときの責任投手
//       （その時に投げていた、または直前まで投げていた自チームの投手）。
//       それが先発で、先発の投球回が規定（予定7回以上なら5回、それ未満は4回）に足りなければ、
//       救援のうち投球回が一番多い投手
// - 敗: 相手が最後に勝ち越した得点を許した投手（その走者を塁に出した投手）
// - S: 勝ったとき、最後に投げた投手（勝利投手でない）。登板時のリードが3点以内か、3回以上投げた
// - H: 勝ったとき、途中で登板した救援（先発・勝・S・最後の投手を除く）で、登板時のリードが3点以内、
//      降板時もリードしていた投手
// 「投手ごとの合計」の試合は、回の単位で判定する（相手の得点はその回の終わりに入ったものとみなす）
import type { LineupRow } from '../lineup'
import { pitcherFirstSeq, pitchersInOrder, runOwners } from './pitching'
import type { SummaryLine } from './boxscore'
import type { ScoringGame } from './state'
import type { PlateAppearance, RunnerEvent } from './types'

export interface DecisionSuggestion {
  W: string | null
  L: string | null
  S: string | null
  H: string[]
}

// 回の並び（1回表=0, 1回裏=1, 2回表=2 …）
function halfIndex(game: ScoringGame, inning: number, isOffense: boolean) {
  return (inning - 1) * 2 + (isOffense === game.batting_first ? 0 : 1)
}

interface Run {
  key: [number, number]
  ours: boolean
  // 相手の得点の責任投手（わかるとき）
  owner: string | null
}

function compareKey(a: [number, number], b: [number, number]) {
  return a[0] - b[0] || a[1] - b[1]
}

export function suggestDecisions(input: {
  game: ScoringGame
  rows: LineupRow[]
  pas: PlateAppearance[]
  events: RunnerEvent[]
  summaries: SummaryLine[]
}): DecisionSuggestion {
  const { game, rows, pas, events, summaries } = input
  const none: DecisionSuggestion = { W: null, L: null, S: null, H: [] }
  if (game.end_reason === '没収') return none

  // ---- 自チームの投手と、投げ始めた回 ----
  const pas_ = [...pas].sort((a, b) => a.seq - b.seq)
  const halfOfSeq = (seq: number) => {
    const p = pas_.find((x) => x.seq >= seq)
    if (!p) return Infinity
    // 攻撃の打席から交代した投手は、次の守備の回から投げる
    const h = halfIndex(game, p.inning, p.is_offense)
    return p.is_offense ? h + 1 : h
  }
  let stints: { id: string; start: number; outs: number }[]
  if (game.defense_mode === 'detailed') {
    const first = pitcherFirstSeq(pas)
    stints = [...first.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([id, seq]) => {
        const p = pas_.find((x) => x.seq === seq)!
        return { id, start: halfIndex(game, p.inning, false), outs: 0 }
      })
    const outs = new Map<string, number>()
    const paById = new Map(pas.map((p) => [p.id, p]))
    for (const e of events) {
      if (e.is_offense || e.to_base !== 'OUT') continue
      const pitcher = e.plate_appearance_id ? paById.get(e.plate_appearance_id)?.pitcher_lineup_id : null
      if (pitcher) outs.set(pitcher, (outs.get(pitcher) ?? 0) + 1)
    }
    for (const s of stints) s.outs = outs.get(s.id) ?? 0
  } else {
    const order = pitchersInOrder(rows)
    const summaryOf = (id: string) => summaries.find((s) => s.lineup_id === id)
    stints = order.map((r, i) => ({ id: r.id, start: i === 0 || r.entered_at === null ? 0 : halfOfSeq(r.entered_at), outs: summaryOf(r.id)?.outs ?? 0 }))
    // 投手成績だけ入っていて打順の画面に投手交代がない人も、登板順で後ろに足す
    for (const s of [...summaries].sort((a, b) => a.order_no - b.order_no)) {
      if (!stints.some((x) => x.id === s.lineup_id)) stints.push({ id: s.lineup_id, start: Infinity, outs: s.outs })
    }
  }
  if (stints.length === 0) return none
  const pitcherAt = (half: number) => [...stints].filter((s) => s.start <= half).pop() ?? stints[0]

  // ---- 得点経過 ----
  const owners = game.defense_mode === 'detailed' ? runOwners(pas, events) : new Map<string, string>()
  const runs: Run[] = []
  for (const e of events) {
    if (e.to_base !== 'H') continue
    if (e.is_offense) runs.push({ key: [halfIndex(game, e.inning, true), e.seq], ours: true, owner: null })
    else if (game.defense_mode === 'detailed') runs.push({ key: [halfIndex(game, e.inning, false), e.seq], ours: false, owner: owners.get(e.id) ?? null })
  }
  if (game.defense_mode === 'summary') {
    game.opponent_innings.forEach((n, i) => {
      for (let k = 0; k < (n ?? 0); k++) runs.push({ key: [halfIndex(game, i + 1, false), Infinity], ours: false, owner: null })
    })
  }
  runs.sort((a, b) => compareKey(a.key, b.key))

  let our = 0
  let opp = 0
  let lastLeadChange: { run: Run; ours: boolean } | null = null
  // その回が始まる前のリード（自チーム − 相手）
  const leadBefore = (half: number) => {
    let o = 0
    let p = 0
    for (const r of runs) {
      if (r.key[0] >= half) break
      if (r.ours) o++
      else p++
    }
    return o - p
  }
  for (const r of runs) {
    const wasAhead = our > opp
    const wasBehind = our < opp
    if (r.ours) our++
    else opp++
    if (our > opp && !wasAhead) lastLeadChange = { run: r, ours: true }
    if (our < opp && !wasBehind) lastLeadChange = { run: r, ours: false }
  }

  if (our === opp || !lastLeadChange) return none

  if (our < opp) {
    // 負け: 決勝点を許した投手
    const run = lastLeadChange.run
    return { ...none, L: run.owner ?? pitcherAt(run.key[0]).id }
  }

  // 勝ち
  const minOuts = (game.scheduled_innings >= 7 ? 5 : 4) * 3
  let W = pitcherAt(lastLeadChange.run.key[0]).id
  const starter = stints[0]
  if (W === starter.id && starter.outs < minOuts && stints.length > 1) {
    W = [...stints.slice(1)].sort((a, b) => b.outs - a.outs)[0].id
  }
  const last = stints[stints.length - 1]
  let S: string | null = null
  if (last.id !== W && last.id !== starter.id) {
    const lead = leadBefore(last.start)
    if ((lead > 0 && lead <= 3) || last.outs >= 9) S = last.id
  }
  const H: string[] = []
  stints.forEach((s, i) => {
    if (i === 0 || s.id === W || s.id === S || s.id === last.id) return
    const next = stints[i + 1]
    const leadIn = leadBefore(s.start)
    const leadOut = next ? leadBefore(next.start) : our - opp
    if (leadIn > 0 && leadIn <= 3 && leadOut > 0) H.push(s.id)
  })
  return { W, L: null, S, H }
}
