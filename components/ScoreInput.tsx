'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { GameRecords } from '@/lib/gameRecords'
import type { LineupRow } from '@/lib/lineup'
import {
  BETWEEN_KINDS,
  buildBetweenRecord,
  defaultTargets,
  lastOperationWithInnings,
  predictBetween,
  withoutInning,
  withoutOperation,
  type BetweenKind,
} from '@/lib/scoring/between'
import { withEarned } from '@/lib/scoring/earned'
import { NO_DIRECTION_RESULTS, OUT_RESULTS, predictPlay, rbiFor } from '@/lib/scoring/predict'
import { buildPlateRecord } from '@/lib/scoring/record'
import { BASES, computeGameState, fielderAt, type GameState, type ScoringGame } from '@/lib/scoring/state'
import type { Base, Bases, FromBase, Move, PaResult, Runner, ToBase } from '@/lib/scoring/types'
import type { Bats, Game, Throws } from '@/lib/types'
import ConfirmDialog from './ConfirmDialog'
import GameOverPanel from './GameOverPanel'
import PitchingSheet from './PitchingSheet'
import SheetFrame from './SheetFrame'

interface Props {
  game: Pick<Game, 'batting_first' | 'lineup_size' | 'defense_mode'>
  ourName: string
  opponentName: string
  // 試合の記録（端末に保存し、裏で送る。lib/gameRecords.ts）
  records: GameRecords
  commit: (next: Partial<GameRecords>) => void
  nameOf: (lineupId: string | null) => string
  batsOf: (row: LineupRow) => Bats | null
  lineupHref: string
  // スコアページ（試合が終わったあとの行き先）
  scoreHref: string
  // 保存状態の表示（上部のスコアの下に出す）
  statusSlot?: React.ReactNode
  // ゲストの試合（試合終了の画面でチーム登録を案内する）
  isGuest: boolean
}

// 結果ボタン。子の選択肢があるものは、最初の値を初期値にする（2タップで記録できるように）
const RESULT_BUTTONS: { label: string; results: PaResult[] }[] = [
  { label: 'ヒット', results: ['単打'] },
  { label: '二塁打', results: ['二塁打'] },
  { label: '三塁打', results: ['三塁打'] },
  { label: '本塁打', results: ['本塁打'] },
  { label: 'ゴロ', results: ['ゴロ'] },
  { label: 'フライ', results: ['フライ'] },
  { label: 'ライナー', results: ['ライナー'] },
  { label: '三振', results: ['空振り三振', '見逃し三振'] },
  { label: '四球', results: ['四球'] },
  { label: '死球', results: ['死球'] },
  { label: '犠打/犠飛', results: ['犠打', '犠飛'] },
  { label: 'その他', results: ['失策出塁', '野選', '振り逃げ', '併殺', '三重殺', '敬遠', 'ファウルフライ', '打撃妨害', '走塁妨害'] },
]

const RESULT_SHORT: Partial<Record<PaResult, string>> = { 空振り三振: '空振り', 見逃し三振: '見逃し', 失策出塁: '失策' }

// グラウンド図の守備位置（viewBox 0〜100）
const FIELD_POS: Record<number, { x: number; y: number; label: string }> = {
  1: { x: 50, y: 66, label: '投' },
  2: { x: 50, y: 93, label: '捕' },
  3: { x: 70, y: 62, label: '一' },
  4: { x: 61, y: 50, label: '二' },
  5: { x: 30, y: 62, label: '三' },
  6: { x: 39, y: 50, label: '遊' },
  7: { x: 18, y: 30, label: '左' },
  8: { x: 50, y: 16, label: '中' },
  9: { x: 82, y: 30, label: '右' },
}

function nearestPosition(x: number, y: number) {
  let best = 1
  let dist = Infinity
  for (const [pos, p] of Object.entries(FIELD_POS)) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2
    if (d < dist) {
      dist = d
      best = Number(pos)
    }
  }
  return best
}

const DEST_LABELS: Record<ToBase | 'stay', string> = { '1': '一塁', '2': '二塁', '3': '三塁', H: '得点', OUT: 'アウト', stay: 'そのまま' }

function destOptions(from: FromBase): (ToBase | 'stay')[] {
  if (from === 'B') return ['1', '2', '3', 'H', 'OUT']
  const n = Number(from)
  const ahead = (['2', '3'] as const).filter((b) => Number(b) > n)
  return ['stay', ...ahead, 'H', 'OUT']
}

function choiceClass(active: boolean) {
  return `min-h-11 rounded-xl border text-sm px-2 transition-colors ${
    active ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]' : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
  }`
}

function Diamond({ bases }: { bases: Bases }) {
  const fill = (b: Base) => (bases[b] ? 'var(--green)' : 'var(--surface)')
  return (
    <svg viewBox="0 0 60 44" className="w-14 h-10 shrink-0" aria-label={`走者: ${BASES.filter((b) => bases[b]).map((b) => `${b}塁`).join('・') || 'なし'}`} role="img">
      <rect x="24" y="2" width="12" height="12" transform="rotate(45 30 8)" fill={fill('2')} stroke="var(--ink-sub)" strokeWidth="1.5" />
      <rect x="42" y="16" width="12" height="12" transform="rotate(45 48 22)" fill={fill('1')} stroke="var(--ink-sub)" strokeWidth="1.5" />
      <rect x="6" y="16" width="12" height="12" transform="rotate(45 12 22)" fill={fill('3')} stroke="var(--ink-sub)" strokeWidth="1.5" />
    </svg>
  )
}

// 自責点の切り替え（守備の回の得点だけ）
function EarnedToggle({ earned, onChange }: { earned: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex gap-1.5 mt-1.5" role="group" aria-label="自責点か">
      {[true, false].map((v) => (
        <button key={String(v)} type="button" aria-pressed={earned === v} onClick={() => onChange(v)} className={`${choiceClass(earned === v)} flex-1 text-xs min-h-9`}>
          {v ? '自責' : '自責なし'}
        </button>
      ))}
    </div>
  )
}

export default function ScoreInput({
  game,
  ourName,
  opponentName,
  records,
  commit,
  nameOf,
  batsOf,
  lineupHref,
  scoreHref,
  statusSlot,
  isGuest,
}: Props) {
  const { lineups: rows, pas, events } = records
  const scoringGame: ScoringGame = useMemo(
    () => ({
      batting_first: game.batting_first,
      lineup_size: game.lineup_size,
      defense_mode: game.defense_mode,
      opponent_innings: records.opponentInnings,
      scheduled_innings: records.scheduledInnings,
      end_reason: records.endReason,
      opponent_lineup_size: records.opponentLineup.length,
    }),
    [game, records.opponentInnings, records.scheduledInnings, records.endReason, records.opponentLineup.length]
  )
  const state = useMemo(() => computeGameState(scoringGame, rows, pas, events), [scoringGame, rows, pas, events])

  const lastOffense = [...pas].filter((p) => p.is_offense).sort((a, b) => b.seq - a.seq)[0]
  const [oppThrows, setOppThrows] = useState<Throws>(lastOffense?.opp_pitcher_throws ?? 'R')
  const [buttonIndex, setButtonIndex] = useState<number | null>(null)
  const [result, setResult] = useState<PaResult | null>(null)
  const [direction, setDirection] = useState<{ pos: number; x: number; y: number } | null>(null)
  const [fielders, setFielders] = useState<number[]>([])
  const [moves, setMoves] = useState<Move[]>([])
  const [rbi, setRbi] = useState(0)
  const [rbiTouched, setRbiTouched] = useState(false)
  // 予想を出したときの記録の位置（画面が先へ進んでいたら、記録の前に予想し直す）
  const [predictedSeq, setPredictedSeq] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [undoOpen, setUndoOpen] = useState(false)
  const [playOpen, setPlayOpen] = useState(false)
  const [pitchingOpen, setPitchingOpen] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [oppRuns, setOppRuns] = useState(0)
  const [reopenOpen, setReopenOpen] = useState(false)
  // 3アウトで攻守交代したときの短い表示（「1回表 終了」）
  const [inningEnd, setInningEnd] = useState<string | null>(null)

  useEffect(() => {
    if (!inningEnd) return
    const t = setTimeout(() => setInningEnd(null), 2500)
    return () => clearTimeout(t)
  }, [inningEnd])

  const top = state.top
  const half = `${state.inning}回${top ? '表' : '裏'}`
  const [topName, bottomName] = game.batting_first ? [ourName, opponentName] : [opponentName, ourName]
  const [topScore, bottomScore] = game.batting_first ? [state.score.our, state.score.opponent] : [state.score.opponent, state.score.our]
  const detailedDefense = !state.isOffense && game.defense_mode === 'detailed'

  const opponentLabel = (slot: number | null) => {
    if (!slot) return '相手'
    const name = records.opponentLineup[slot - 1]?.trim()
    return name ? `${name}（${slot}番）` : `相手の${slot}番`
  }
  const runnerName = (r: Runner | null | undefined) => (!r ? '' : r.lineupId ? nameOf(r.lineupId) : opponentLabel(r.opponentSlot))

  function reset() {
    setButtonIndex(null)
    setResult(null)
    setDirection(null)
    setFielders([])
    setMoves([])
    setRbi(0)
    setRbiTouched(false)
    setError(null)
  }

  // 記録を保存して画面を進める。攻守が替わったら「◯回表 終了」を出す
  function save(next: Partial<GameRecords>) {
    const after = computeGameState(
      {
        ...scoringGame,
        opponent_innings: next.opponentInnings ?? scoringGame.opponent_innings,
        scheduled_innings: next.scheduledInnings ?? scoringGame.scheduled_innings,
        end_reason: next.endReason ?? scoringGame.end_reason,
      },
      next.lineups ?? rows,
      next.pas ?? pas,
      next.events ?? events
    )
    if (!after.over && (after.inning !== state.inning || after.isOffense !== state.isOffense)) setInningEnd(`${half} 終了`)
    commit(next)
    reset()
  }

  // 守備の回は、得点に自責点の予想を付ける
  function predictFor(r: PaResult, s: GameState) {
    const p = predictPlay(r, s.bases, s.outs)
    return { ...p, moves: s.isOffense ? p.moves : withEarned(p.moves, s.bases, s.opponentSlot, events, s.inning) }
  }

  function chooseResult(r: PaResult) {
    const p = predictFor(r, state)
    setResult(r)
    setPredictedSeq(state.nextEventSeq)
    setMoves(p.moves)
    setRbi(p.rbi)
    setRbiTouched(false)
    if (NO_DIRECTION_RESULTS.includes(r)) {
      setDirection(null)
      setFielders([])
    }
    setError(null)
  }

  function setDest(from: FromBase, to: ToBase | 'stay') {
    if (!result) return
    const reason = moves.find((m) => m.from === from)?.reason ?? moves.find((m) => m.from === 'B')?.reason ?? '打球'
    let next = moves.filter((m) => m.from !== from)
    if (to !== 'stay') next.push({ from, to, reason })
    if (!state.isOffense) next = withEarned(next, state.bases, state.opponentSlot, events, state.inning)
    setMoves(next)
    if (!rbiTouched) setRbi(rbiFor(result, next))
  }

  function setEarned(from: FromBase, earned: boolean) {
    setMoves(moves.map((m) => (m.from === from ? { ...m, earned } : m)))
  }

  function tapField(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    setDirection({ pos: nearestPosition(x * 100, y * 100), x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })
  }

  // 走者が同じ塁に2人いないか
  const conflict = useMemo(() => {
    const dest = new Map<string, number>()
    for (const b of BASES) {
      if (!state.bases[b]) continue
      const m = moves.find((x) => x.from === b)
      const to = m ? m.to : b
      if (to === '1' || to === '2' || to === '3') dest.set(to, (dest.get(to) ?? 0) + 1)
    }
    const bm = moves.find((m) => m.from === 'B')
    if (bm && (bm.to === '1' || bm.to === '2' || bm.to === '3')) dest.set(bm.to, (dest.get(bm.to) ?? 0) + 1)
    return [...dest].some(([, n]) => n > 1)
  }, [moves, state.bases])

  function record() {
    if (!result) return
    // 結果を選んだあとに記録が進んでいた（塁上が変わった）ときは、今の塁上で予想し直す
    const fresh = predictedSeq !== state.nextEventSeq ? predictFor(result, state) : null
    const useMoves = fresh ? fresh.moves : moves
    if (!useMoves.some((m) => m.from === 'B')) {
      setError('打者がどうなったかを選んでください。')
      return
    }
    if (detailedDefense && result === '失策出塁' && fielders.length === 0) {
      setError('失策した守備者を選んでください。')
      return
    }
    const rec = buildPlateRecord(
      state,
      {
        result,
        moves: useMoves,
        rbi: fresh ? fresh.rbi : rbi,
        fielders: fielders.length ? fielders.join('-') : null,
        direction: NO_DIRECTION_RESULTS.includes(result) ? null : direction,
        oppPitcherThrows: state.isOffense ? oppThrows : null,
      },
      () => crypto.randomUUID()
    )
    save({ pas: [...pas, rec.pa], events: [...events, ...rec.events] })
  }

  function recordPlay(playMoves: Move[]) {
    if (playMoves.length === 0) return '走者の動きを選んでください。'
    save({ events: [...events, ...buildBetweenRecord(state, playMoves, () => crypto.randomUUID())] })
    setPlayOpen(false)
    return null
  }

  // 「投手ごとの合計」の守備の回を終える（相手のこの回の得点を保存）
  function finishDefenseInning() {
    const next = [...records.opponentInnings]
    while (next.length < state.inning - 1) next.push(null)
    next[state.inning - 1] = oppRuns
    save({ opponentInnings: next })
    setOppRuns(0)
  }

  const lastOp = lastOperationWithInnings(game.batting_first, pas, events, records.opponentInnings)
  const baseLabel = (b: string) => (b === 'H' ? '本塁' : b === 'OUT' ? 'アウト' : b === 'B' ? '打者' : `${b}塁`)
  // 取り消す操作の1行の説明
  const lastOpLabel = !lastOp
    ? ''
    : lastOp.kind === 'pa'
      ? `${lastOp.pa.inning}回 ${lastOp.pa.is_offense ? nameOf(lastOp.pa.batter_lineup_id) : opponentLabel(lastOp.pa.opponent_batting_slot)}の打席（${lastOp.pa.result}）`
      : lastOp.kind === 'play'
        ? `${lastOp.events[0].inning}回 ${lastOp.events[0].reason}（${lastOp.events
            .map((e) => `${e.runner_lineup_id ? nameOf(e.runner_lineup_id) : opponentLabel(e.opponent_slot)} ${baseLabel(e.from_base)}→${baseLabel(e.to_base)}`)
            .join('、')}）`
        : `${lastOp.inning}回 ${opponentName}の得点（${lastOp.runs}点）`

  function undo() {
    if (!lastOp) return
    if (lastOp.kind === 'inning') commit({ opponentInnings: withoutInning(records.opponentInnings, lastOp.inning) })
    else commit(withoutOperation(lastOp, pas, events))
    setUndoOpen(false)
    reset()
  }

  const batter = state.batter
  const batterBats = batter ? batsOf(batter) : null
  const batterSide = batterBats === 'S' ? (oppThrows === 'R' ? '左打席' : '右打席') : batterBats === 'L' ? '左打' : batterBats === 'R' ? '右打' : null
  const hasRunners = BASES.some((b) => state.bases[b])
  const showFielders = result && (OUT_RESULTS.includes(result) || result === '失策出塁' || result === '野選')
  // 失策を記録する自チームの選手（守備のときだけ。最後に選んだ守備者）
  const errorFielder =
    detailedDefense && result === '失策出塁' && fielders.length ? fielderAt(rows, String(fielders[fielders.length - 1]), state.nextSeq) : null
  const participants: { from: FromBase; name: string }[] = [
    ...(['3', '2', '1'] as Base[]).filter((b) => state.bases[b]).map((b) => ({ from: b as FromBase, name: runnerName(state.bases[b]) })),
    ...(state.isOffense
      ? batter
        ? [{ from: 'B' as FromBase, name: nameOf(batter.id) }]
        : []
      : state.opponentSlot
        ? [{ from: 'B' as FromBase, name: opponentLabel(state.opponentSlot) }]
        : []),
  ]
  // 打席を入力できる状態か
  const canInput = records.status !== '確定' && !state.over && !state.defensePending && (state.isOffense ? !!batter : !!state.pitcher && !!state.opponentSlot)

  return (
    <div className="pb-28">
      {/* 上部: イニング・アウト・走者・得点 */}
      <div className="sticky top-14 z-30 -mx-4 px-4 py-2 bg-[var(--bg)]/95 backdrop-blur border-b border-[var(--line)]">
        <div className="flex items-center gap-3">
          <div className="shrink-0">
            <p className="text-base font-black text-[var(--ink)] leading-tight">{state.over ? '試合終了' : half}</p>
            <p className="text-[11px] text-[var(--ink-mute)]">{state.over ? `${records.scheduledInnings}回制` : state.isOffense ? '攻撃' : '守備'}</p>
          </div>
          <div className="flex gap-1 shrink-0" aria-label={`${state.outs}アウト`} role="img">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`w-3 h-3 rounded-full border ${i < state.outs ? 'bg-[#C2410C] border-[#C2410C]' : 'border-[var(--line)]'}`} />
            ))}
          </div>
          <Diamond bases={state.over ? { '1': null, '2': null, '3': null } : state.bases} />
          <div className="flex-1 min-w-0 text-right text-xs leading-tight">
            <p className="truncate">
              <span className="text-[var(--ink-sub)]">{topName}</span> <span className="font-black text-base text-[var(--ink)] tabular-nums">{topScore}</span>
            </p>
            <p className="truncate">
              <span className="text-[var(--ink-sub)]">{bottomName}</span> <span className="font-black text-base text-[var(--ink)] tabular-nums">{bottomScore}</span>
            </p>
          </div>
        </div>
        {statusSlot && <div className="mt-1 text-right">{statusSlot}</div>}
      </div>

      {inningEnd && (
        <p role="status" className="mt-3 text-center text-sm font-bold text-white bg-[var(--ink)] rounded-xl py-2">
          {inningEnd}
        </p>
      )}

      {records.status === '確定' ? (
        <section className="mt-4 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3 text-center">
          <p className="text-base font-bold text-[var(--ink)]">この試合は確定しています</p>
          <p className="text-sm text-[var(--ink-sub)]">修正するときは、入力中に戻してください。</p>
          <button type="button" onClick={() => setReopenOpen(true)} className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base">
            入力中に戻して修正する
          </button>
          <Link href={scoreHref} className="block text-sm text-[var(--green)] underline min-h-9">
            スコアページへ
          </Link>
        </section>
      ) : state.over ? (
        <GameOverPanel
          over={state.over}
          ourName={ourName}
          opponentName={opponentName}
          score={state.score}
          scheduledInnings={records.scheduledInnings}
          scoreHref={scoreHref}
          isGuest={isGuest}
          onExtend={() => commit({ scheduledInnings: records.scheduledInnings + 1 })}
          onResume={() => commit({ endReason: '通常', forfeitResult: null })}
        />
      ) : state.defensePending ? (
        // 守備の記録方式「投手ごとの合計」: 相手のこの回の得点だけを入れる
        <section className="mt-4 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-4">
          <div className="text-center">
            <p className="text-base font-bold text-[var(--ink)]">{half}は守備（{opponentName}の攻撃）</p>
            <p className="text-sm text-[var(--ink-sub)] mt-1">
              投手: {state.pitcher ? nameOf(state.pitcher.id) : '未設定'}
              <Link href={lineupHref} className="ml-2 text-[var(--green)] font-bold underline">
                投手交代
              </Link>
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-[var(--ink-mute)] text-center mb-2">相手のこの回の得点</p>
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setOppRuns(Math.max(0, oppRuns - 1))}
                disabled={oppRuns <= 0}
                aria-label="得点を減らす"
                className="w-14 h-14 rounded-2xl border border-[var(--line)] text-2xl font-bold disabled:opacity-30"
              >
                −
              </button>
              <span className="w-16 text-center text-4xl font-black text-[var(--ink)] tabular-nums" aria-live="polite">
                {oppRuns}
              </span>
              <button
                type="button"
                onClick={() => setOppRuns(Math.min(99, oppRuns + 1))}
                aria-label="得点を増やす"
                className="w-14 h-14 rounded-2xl border border-[var(--line)] text-2xl font-bold"
              >
                ＋
              </button>
            </div>
          </div>
          <button type="button" onClick={finishDefenseInning} className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base">
            この回を終える
          </button>
          <p className="text-xs text-[var(--ink-mute)] text-center">投手ごとの成績は、下の「投手成績」からいつでも入れられます。</p>
        </section>
      ) : state.isOffense && !batter ? (
        <section className="mt-4 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <p className="text-sm text-[var(--ink-sub)]">{state.battingSlot}番の打者が打順に入っていません。先に打順を入れてください。</p>
          <Link href={lineupHref} className="block text-center bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm">
            打順と交代を入力する
          </Link>
        </section>
      ) : !state.isOffense && !state.pitcher ? (
        <section className="mt-4 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          <p className="text-sm text-[var(--ink-sub)]">
            {half}は守備です。投手（守備位置「投」）が決まっていません。打順の画面で投手を入れてください。
          </p>
          <Link href={lineupHref} className="block text-center bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm">
            打順と交代を入力する
          </Link>
        </section>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 今の打者と投手 */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-3 flex items-center gap-3">
            <span
              className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-black ${
                state.isOffense ? 'bg-[var(--green-bg)] text-[var(--green)]' : 'bg-[#FDECEC] text-[#A32D2D]'
              }`}
            >
              {state.isOffense ? state.battingSlot : state.opponentSlot}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-base font-black text-[var(--ink)] truncate">
                {state.isOffense ? nameOf(batter!.id) : opponentLabel(state.opponentSlot)}
              </p>
              <p className="text-xs text-[var(--ink-mute)]">
                {state.isOffense ? `${state.battingSlot}番${batterSide ? `・${batterSide}` : ''}` : `${opponentName}の打者`}
              </p>
            </div>
            {state.isOffense ? (
              <div className="shrink-0 text-center">
                <p className="text-[10px] text-[var(--ink-mute)] mb-0.5">相手投手</p>
                <div className="flex rounded-lg border border-[var(--line)] overflow-hidden" role="group" aria-label="相手投手の左右">
                  {(['R', 'L'] as Throws[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={oppThrows === t}
                      onClick={() => setOppThrows(t)}
                      className={`w-11 min-h-11 text-sm ${oppThrows === t ? 'bg-[var(--ink)] text-[var(--bg)] font-bold' : 'text-[var(--ink-sub)]'}`}
                    >
                      {t === 'R' ? '右' : '左'}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="shrink-0 text-right max-w-[40%]">
                <p className="text-[10px] text-[var(--ink-mute)]">投手</p>
                <p className="text-sm font-bold text-[var(--ink)] truncate">{nameOf(state.pitcher!.id)}</p>
              </div>
            )}
          </section>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPlayOpen(true)}
              disabled={!hasRunners}
              className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-bold text-[var(--ink)] disabled:opacity-40"
            >
              走者のプレー
            </button>
            <Link
              href={lineupHref}
              className="min-h-11 flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-bold text-[var(--ink)]"
            >
              {state.isOffense ? '交代（代打・代走など）' : '交代（投手・守備）'}
            </Link>
          </div>

          {/* ① 結果 */}
          <section className="space-y-2">
            <p className="text-xs font-bold text-[var(--ink-mute)]">① 結果</p>
            <div className="grid grid-cols-4 gap-2">
              {RESULT_BUTTONS.map((b, i) => (
                <button
                  key={b.label}
                  type="button"
                  aria-pressed={buttonIndex === i}
                  onClick={() => {
                    setButtonIndex(i)
                    if (b.results.length === 1 || b.label !== 'その他') chooseResult(b.results[0])
                    else {
                      setResult(null)
                      setMoves([])
                    }
                  }}
                  className={`${choiceClass(buttonIndex === i)} min-h-12 text-[13px]`}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {buttonIndex !== null && RESULT_BUTTONS[buttonIndex].results.length > 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {RESULT_BUTTONS[buttonIndex].results.map((r) => (
                  <button key={r} type="button" aria-pressed={result === r} onClick={() => chooseResult(r)} className={`${choiceClass(result === r)} px-3 text-[13px]`}>
                    {RESULT_SHORT[r] ?? r}
                  </button>
                ))}
              </div>
            )}
          </section>

          {result && !NO_DIRECTION_RESULTS.includes(result) && (
            <section className="space-y-2">
              <p className="text-xs font-bold text-[var(--ink-mute)]">② 打球方向（任意・グラウンドをタップ）</p>
              <svg
                viewBox="0 0 100 100"
                onClick={tapField}
                className="w-full max-w-[18rem] mx-auto block touch-manipulation cursor-crosshair"
                role="img"
                aria-label="グラウンド図"
              >
                <path d="M50 97 L2 49 A48 48 0 0 1 98 49 Z" fill="var(--green-bg)" stroke="var(--line)" />
                <path d="M50 92 L70 70 L50 48 L30 70 Z" fill="#E9DCC6" stroke="var(--line)" />
                {Object.entries(FIELD_POS).map(([pos, p]) => (
                  <text key={pos} x={p.x} y={p.y} fontSize="5" textAnchor="middle" fill={direction?.pos === Number(pos) ? 'var(--green)' : 'var(--ink-mute)'} fontWeight={direction?.pos === Number(pos) ? 700 : 400}>
                    {p.label}
                  </text>
                ))}
                {direction && <circle cx={direction.x * 100} cy={direction.y * 100} r="2.5" fill="#C2410C" />}
              </svg>
              {direction && (
                <p className="text-xs text-center text-[var(--ink-sub)]">
                  {FIELD_POS[direction.pos].label}方向
                  <button type="button" onClick={() => setDirection(null)} className="ml-2 underline text-[var(--ink-mute)]">
                    消す
                  </button>
                </p>
              )}
              {showFielders && (
                <div>
                  <p className="text-xs text-[var(--ink-mute)] mb-1">
                    {detailedDefense && result === '失策出塁' ? '失策した守備者' : '処理した守備者（順にタップ）'}:{' '}
                    <span className="font-bold text-[var(--ink)]">{fielders.join('-') || '—'}</span>
                    {fielders.length > 0 && (
                      <button type="button" onClick={() => setFielders([])} className="ml-2 underline">
                        消す
                      </button>
                    )}
                  </p>
                  <div className="grid grid-cols-9 gap-1">
                    {Object.entries(FIELD_POS).map(([pos, p]) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          // 失策は守備者1人（選び直せる）、アウトは並びを順に
                          if (detailedDefense && result === '失策出塁') setFielders([Number(pos)])
                          else if (fielders.length < 7) setFielders([...fielders, Number(pos)])
                        }}
                        aria-label={`${pos} ${p.label}`}
                        className="min-h-11 rounded-lg border border-[var(--line)] text-xs text-[var(--ink)]"
                      >
                        {pos}
                        <span className="block text-[10px] text-[var(--ink-mute)]">{p.label}</span>
                      </button>
                    ))}
                  </div>
                  {detailedDefense && result === '失策出塁' && (
                    <p className="text-xs text-[var(--ink-sub)] mt-1">
                      {errorFielder ? `失策の記録先: ${nameOf(errorFielder.id)}` : fielders.length ? 'この守備位置の選手が打順にいません' : '守備位置を選ぶと、その時の守備者に記録します'}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {result && (
            <section className="space-y-2">
              <p className="text-xs font-bold text-[var(--ink-mute)]">③ 走者の動き（予想。違えば直す）</p>
              <ul className="space-y-2">
                {participants.map((p) => {
                  const move = moves.find((m) => m.from === p.from)
                  const current = move?.to ?? 'stay'
                  return (
                    <li key={p.from} className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-2">
                      <p className="text-xs text-[var(--ink-sub)] mb-1.5 truncate">
                        <span className="font-bold text-[var(--ink)]">{p.from === 'B' ? '打者' : `${p.from}塁`}</span> {p.name}
                      </p>
                      <div className="flex gap-1.5">
                        {destOptions(p.from).map((d) => (
                          <button key={d} type="button" aria-pressed={current === d} onClick={() => setDest(p.from, d)} className={`${choiceClass(current === d)} flex-1 text-xs px-1`}>
                            {DEST_LABELS[d]}
                          </button>
                        ))}
                      </div>
                      {!state.isOffense && move?.to === 'H' && <EarnedToggle earned={move.earned !== false} onChange={(v) => setEarned(p.from, v)} />}
                    </li>
                  )
                })}
              </ul>
              {conflict && <p className="text-xs text-[#9A6B00]">同じ塁に2人の走者がいます。確認してください。</p>}
              <div className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-xl p-2">
                <span className="text-sm text-[var(--ink)] pl-1">{state.isOffense ? '打点' : '打点（相手）'}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRbi(Math.max(0, rbi - 1))
                      setRbiTouched(true)
                    }}
                    className="w-11 h-11 rounded-lg border border-[var(--line)] text-lg"
                    aria-label="打点を減らす"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-lg font-black tabular-nums">{rbi}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setRbi(Math.min(4, rbi + 1))
                      setRbiTouched(true)
                    }}
                    className="w-11 h-11 rounded-lg border border-[var(--line)] text-lg"
                    aria-label="打点を増やす"
                  >
                    ＋
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* 画面の状態によらず出す: 投手成績・試合終了・取り消し */}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setPitchingOpen(true)}
          className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-bold text-[var(--ink)]"
        >
          投手成績
        </button>
        {!state.over && records.status !== '確定' && (
          <button
            type="button"
            onClick={() => setEndOpen(true)}
            className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-bold text-[var(--ink)]"
          >
            試合終了
          </button>
        )}
      </div>
      {lastOp && records.status !== '確定' && (
        <button type="button" onClick={() => setUndoOpen(true)} className="mt-2 w-full text-xs text-[var(--ink-mute)] underline min-h-11">
          直前の操作を取り消す
        </button>
      )}

      {canInput && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--line)] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="max-w-md mx-auto space-y-1">
            {error && <p className="text-xs text-[#A3462B]">{error}</p>}
            <button
              type="button"
              onClick={record}
              disabled={!result}
              className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base disabled:opacity-40"
            >
              記録して次の打者へ
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={reopenOpen}
        title="入力中に戻して修正しますか？"
        description="確定を取り消して「入力中」に戻します。修正が終わったら、スコアページでもう一度確定してください。"
        confirmLabel="入力中に戻す"
        onConfirm={() => {
          commit({ status: '入力中' })
          setReopenOpen(false)
        }}
        onClose={() => setReopenOpen(false)}
      />

      <ConfirmDialog
        open={undoOpen}
        title="直前の操作を取り消しますか？"
        description={lastOpLabel}
        confirmLabel="取り消す"
        onConfirm={undo}
        onClose={() => setUndoOpen(false)}
      />

      {endOpen && (
        <EndGameSheet
          onEnd={(reason) => {
            setEndOpen(false)
            commit({ endReason: reason })
          }}
          onClose={() => setEndOpen(false)}
        />
      )}

      {pitchingOpen && (
        <PitchingSheet
          mode={game.defense_mode}
          records={records}
          opponentRuns={state.score.opponent}
          nameOf={nameOf}
          onSave={(pitchingSummaries) => commit({ pitchingSummaries })}
          onClose={() => setPitchingOpen(false)}
        />
      )}

      {playOpen && (
        <BetweenSheet
          bases={state.bases}
          runnerName={runnerName}
          isDefense={!state.isOffense}
          withEarnedFlags={(m) => withEarned(m, state.bases, null, events, state.inning)}
          fielderName={(pos) => {
            const f = fielderAt(rows, String(pos), state.nextSeq)
            return f ? nameOf(f.id) : null
          }}
          onSave={recordPlay}
          onClose={() => setPlayOpen(false)}
        />
      )}
    </div>
  )
}

// 試合を途中で終える（時間切れ・コールド）
function EndGameSheet({ onEnd, onClose }: { onEnd: (reason: '時間切れ' | 'コールド') => void; onClose: () => void }) {
  return (
    <SheetFrame title="試合を終える" onClose={onClose}>
      <p className="text-sm text-[var(--ink-sub)] leading-relaxed">
        予定の回の前に試合を終えます。終わり方を選んでください。あとから「試合を再開する」で続きを入力できます。
      </p>
      <div className="grid grid-cols-2 gap-2">
        {(['時間切れ', 'コールド'] as const).map((r) => (
          <button key={r} type="button" onClick={() => onEnd(r)} className="min-h-12 rounded-xl border border-[var(--line)] text-base font-bold text-[var(--ink)]">
            {r}
          </button>
        ))}
      </div>
    </SheetFrame>
  )
}

// 打席と打席の間のプレー（盗塁・暴投など）
function BetweenSheet({
  bases,
  runnerName,
  isDefense,
  withEarnedFlags,
  fielderName,
  onSave,
  onClose,
}: {
  bases: Bases
  runnerName: (r: Runner | null | undefined) => string
  isDefense: boolean
  withEarnedFlags: (moves: Move[]) => Move[]
  // 守備の回の失策: その守備位置にいる自チームの選手の名前
  fielderName: (position: number) => string | null
  onSave: (moves: Move[]) => string | null
  onClose: () => void
}) {
  const flag = (m: Move[]) => (isDefense ? withEarnedFlags(m) : m)
  const [kind, setKind] = useState<BetweenKind>('盗塁')
  const [targets, setTargets] = useState<Base[]>(() => defaultTargets('盗塁', bases))
  const [moves, setMoves] = useState<Move[]>(() => flag(predictBetween('盗塁', bases, defaultTargets('盗塁', bases))))
  const [error, setError] = useState<string | null>(null)
  // 守備の回の失策をした守備位置
  const [errorPos, setErrorPos] = useState<number | null>(null)
  const runners = (['3', '2', '1'] as Base[]).filter((b) => bases[b])
  const needsFielder = isDefense && kind === '失策'

  function chooseKind(k: BetweenKind) {
    const t = defaultTargets(k, bases)
    setKind(k)
    setTargets(t)
    setMoves(flag(predictBetween(k, bases, t)))
    setError(null)
  }

  function toggleTarget(b: Base) {
    const t = targets.includes(b) ? targets.filter((x) => x !== b) : [...targets, b]
    setTargets(t)
    setMoves(flag(predictBetween(kind, bases, t)))
  }

  function setDest(from: Base, to: ToBase | 'stay') {
    const next = moves.filter((m) => m.from !== from)
    if (to !== 'stay') next.push({ from, to, reason: kind })
    setMoves(flag(next))
    if (to === 'stay') setTargets(targets.filter((x) => x !== from))
    else if (!targets.includes(from)) setTargets([...targets, from])
  }

  function submit() {
    setError(null)
    if (needsFielder && !errorPos) {
      setError('失策した守備者を選んでください。')
      return
    }
    const err = onSave(needsFielder ? moves.map((m) => (m.reason === '失策' ? { ...m, errorPosition: errorPos! } : m)) : moves)
    if (err) setError(err)
  }

  return (
    <SheetFrame title="走者のプレー" onClose={onClose}>
      <div>
        <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">何が起きたか</p>
        <div className="grid grid-cols-4 gap-2">
          {BETWEEN_KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => chooseKind(k)} className={`${choiceClass(kind === k)} text-[13px]`}>
              {k}
            </button>
          ))}
        </div>
        {kind === 'ボーク' && <p className="text-xs text-[var(--ink-mute)] mt-1.5">ボークは全走者が1つ進みます。</p>}
      </div>

      {kind !== 'ボーク' && (
        <div>
          <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">対象の走者</p>
          <div className="flex flex-wrap gap-2">
            {runners.map((b) => (
              <button key={b} type="button" aria-pressed={targets.includes(b)} onClick={() => toggleTarget(b)} className={`${choiceClass(targets.includes(b))} px-3`}>
                {b}塁 {runnerName(bases[b])}
              </button>
            ))}
          </div>
        </div>
      )}

      {needsFielder && (
        <div>
          <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">失策した守備者</p>
          <div className="grid grid-cols-9 gap-1">
            {(['投', '捕', '一', '二', '三', '遊', '左', '中', '右'] as const).map((label, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={errorPos === i + 1}
                aria-label={`${i + 1} ${label}`}
                onClick={() => setErrorPos(i + 1)}
                className={`${choiceClass(errorPos === i + 1)} px-0 text-xs`}
              >
                {label}
              </button>
            ))}
          </div>
          {errorPos && (
            <p className="text-xs text-[var(--ink-sub)] mt-1">
              {fielderName(errorPos) ? `失策の記録先: ${fielderName(errorPos)}` : 'この守備位置の選手が打順にいません'}
            </p>
          )}
        </div>
      )}

      <div>
        <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">走者の動き（予想。違えば直す）</p>
        <ul className="space-y-2">
          {runners.map((b) => {
            const move = moves.find((m) => m.from === b)
            const current = move?.to ?? 'stay'
            return (
              <li key={b} className="bg-[var(--bg)] border border-[var(--line)] rounded-xl p-2">
                <p className="text-xs text-[var(--ink-sub)] mb-1.5 truncate">
                  <span className="font-bold text-[var(--ink)]">{b}塁</span> {runnerName(bases[b])}
                </p>
                <div className="flex gap-1.5">
                  {destOptions(b).map((d) => (
                    <button key={d} type="button" aria-pressed={current === d} onClick={() => setDest(b, d)} className={`${choiceClass(current === d)} flex-1 text-xs px-1`}>
                      {DEST_LABELS[d]}
                    </button>
                  ))}
                </div>
                {isDefense && move?.to === 'H' && (
                  <EarnedToggle earned={move.earned !== false} onChange={(v) => setMoves(moves.map((m) => (m.from === b ? { ...m, earned: v } : m)))} />
                )}
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-[var(--ink-mute)] mt-1.5">この得点は打点になりません。</p>
      </div>

      {error && <p className="text-xs text-[#A3462B]">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={moves.length === 0}
        className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base disabled:opacity-40"
      >
        記録する
      </button>
    </SheetFrame>
  )
}
