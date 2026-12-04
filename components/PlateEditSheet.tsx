'use client'

import { useMemo, useState } from 'react'
import type { GameRecords } from '@/lib/gameRecords'
import { withEarned } from '@/lib/scoring/earned'
import { deletePlate, insertPlateBefore, replacePlate, stateBefore } from '@/lib/scoring/edit'
import { plateNotation, POSITION_SHORT } from '@/lib/scoring/notation'
import { NO_DIRECTION_RESULTS, predictPlay, rbiFor } from '@/lib/scoring/predict'
import { buildPlateRecord } from '@/lib/scoring/record'
import type { ScoringGame } from '@/lib/scoring/state'
import type { Base, FromBase, Move, PaResult, Runner, ToBase } from '@/lib/scoring/types'
import ConfirmDialog from './ConfirmDialog'
import SheetFrame from './SheetFrame'

const RESULTS: PaResult[] = [
  '単打',
  '二塁打',
  '三塁打',
  '本塁打',
  'ゴロ',
  'フライ',
  'ライナー',
  'ファウルフライ',
  '空振り三振',
  '見逃し三振',
  '振り逃げ',
  '四球',
  '敬遠',
  '死球',
  '犠打',
  '犠飛',
  '失策出塁',
  '野選',
  '併殺',
  '三重殺',
  '打撃妨害',
  '走塁妨害',
]

const DEST_LABELS: Record<ToBase | 'stay', string> = { '1': '一塁', '2': '二塁', '3': '三塁', H: '得点', OUT: 'アウト', stay: 'そのまま' }

function destOptions(from: FromBase): (ToBase | 'stay')[] {
  if (from === 'B') return ['1', '2', '3', 'H', 'OUT']
  const n = Number(from)
  return ['stay', ...(['2', '3'] as const).filter((b) => Number(b) > n), 'H', 'OUT']
}

function choiceClass(active: boolean) {
  return `min-h-11 rounded-xl border text-sm px-2 transition-colors ${
    active ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]' : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
  }`
}

interface Props {
  game: ScoringGame
  records: GameRecords
  paId: string
  // edit: その打席を直す、insert: その打席の前に打席を入れる
  mode: 'edit' | 'insert'
  nameOf: (lineupId: string | null) => string
  opponentLabel: (slot: number | null) => string
  onSave: (next: Pick<GameRecords, 'pas' | 'events'>) => void
  onClose: () => void
}

// スコアページから、あとで打席を修正・削除・挿入する。変えたあとは以降の記録を読み直して整える（lib/scoring/edit.ts）
export default function PlateEditSheet({ game, records, paId, mode, nameOf, opponentLabel, onSave, onClose }: Props) {
  const { lineups: rows, pas, events } = records
  const target = pas.find((p) => p.id === paId)!
  const before = useMemo(() => stateBefore(game, rows, pas, events, paId), [game, rows, pas, events, paId])
  const editing = mode === 'edit'

  const [result, setResult] = useState<PaResult | null>(editing ? target.result : null)
  const [pos, setPos] = useState<number | null>(editing ? target.direction_pos ?? null : null)
  const [fielders, setFielders] = useState<string>(editing ? target.fielders ?? '' : '')
  const [moves, setMoves] = useState<Move[]>(() =>
    editing
      ? events
          .filter((e) => e.plate_appearance_id === paId)
          .map((e) => ({ from: e.from_base, to: e.to_base, reason: e.reason, ...(e.earned === false ? { earned: false } : {}) }))
      : []
  )
  const [rbi, setRbi] = useState(editing ? target.rbi : 0)
  const [error, setError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const offense = editing ? target.is_offense : before.isOffense
  // 挿入するときの打者は、その時点の次の打者
  const batterLabel = editing
    ? target.is_offense
      ? nameOf(target.batter_lineup_id)
      : opponentLabel(target.opponent_batting_slot)
    : before.isOffense
      ? before.batter
        ? nameOf(before.batter.id)
        : '（打順に打者がいません）'
      : opponentLabel(before.opponentSlot)
  const runnerName = (r: Runner | null | undefined) => (!r ? '' : r.lineupId ? nameOf(r.lineupId) : opponentLabel(r.opponentSlot))

  function flag(m: Move[]) {
    return offense ? m : withEarned(m, before.bases, before.opponentSlot, events.filter((e) => e.plate_appearance_id !== paId), before.inning)
  }

  function chooseResult(r: PaResult) {
    const p = predictPlay(r, before.bases, before.outs)
    setResult(r)
    setMoves(flag(p.moves))
    setRbi(p.rbi)
    if (NO_DIRECTION_RESULTS.includes(r)) {
      setPos(null)
      setFielders('')
    }
    setError(null)
  }

  function setDest(from: FromBase, to: ToBase | 'stay') {
    if (!result) return
    const reason = moves.find((m) => m.from === from)?.reason ?? moves.find((m) => m.from === 'B')?.reason ?? '打球'
    const next = moves.filter((m) => m.from !== from)
    if (to !== 'stay') next.push({ from, to, reason })
    const flagged = flag(next)
    setMoves(flagged)
    setRbi(rbiFor(result, flagged))
  }

  function save() {
    if (!result) {
      setError('結果を選んでください。')
      return
    }
    if (!moves.some((m) => m.from === 'B')) {
      setError('打者がどうなったかを選んでください。')
      return
    }
    // 修正: 打者・攻守は元の打席のまま。挿入: その時点の打者
    const base = editing
      ? {
          ...before,
          isOffense: target.is_offense,
          inning: target.inning,
          batter: target.is_offense ? rows.find((r) => r.id === target.batter_lineup_id) ?? before.batter : null,
          opponentSlot: target.is_offense ? null : target.opponent_batting_slot,
          pitcher: target.is_offense ? null : rows.find((r) => r.id === target.pitcher_lineup_id) ?? before.pitcher,
        }
      : before
    if (base.isOffense ? !base.batter : !base.opponentSlot || !base.pitcher) {
      setError('打者か投手が決まっていないため、ここには打席を入れられません。')
      return
    }
    const rec = buildPlateRecord(
      base,
      {
        result,
        moves,
        rbi,
        fielders: fielders || null,
        direction: pos ? { pos, x: target.direction_x ?? 0.5, y: target.direction_y ?? 0.5 } : null,
        oppPitcherThrows: base.isOffense ? (editing ? target.opp_pitcher_throws : 'R') : null,
      },
      () => crypto.randomUUID()
    )
    const next = editing ? replacePlate(game, rows, pas, events, paId, rec) : insertPlateBefore(game, rows, pas, events, paId, rec)
    onSave(next)
    onClose()
  }

  function remove() {
    onSave(deletePlate(game, rows, pas, events, paId))
    setDeleteOpen(false)
    onClose()
  }

  const participants: { from: FromBase; name: string }[] = [
    ...(['3', '2', '1'] as Base[]).filter((b) => before.bases[b]).map((b) => ({ from: b as FromBase, name: runnerName(before.bases[b]) })),
    { from: 'B', name: batterLabel },
  ]
  const title = editing ? `${target.inning}回 ${batterLabel}の打席（${plateNotation(target)}）` : `${target.inning}回 この打席の前に入れる`

  return (
    <>
      <SheetFrame title={editing ? '打席を修正' : '打席を挿入'} onClose={onClose}>
        <p className="text-sm font-bold text-[var(--ink)]">{title}</p>
        {!editing && <p className="text-xs text-[var(--ink-mute)] -mt-3">打者: {batterLabel}。入れたあとの打席は、塁状況などを読み直して整えます。</p>}

        <div>
          <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">結果</p>
          <div className="grid grid-cols-4 gap-1.5">
            {RESULTS.map((r) => (
              <button key={r} type="button" aria-pressed={result === r} onClick={() => chooseResult(r)} className={`${choiceClass(result === r)} text-xs px-1`}>
                {r}
              </button>
            ))}
          </div>
        </div>

        {result && !NO_DIRECTION_RESULTS.includes(result) && (
          <div>
            <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">打球方向（任意）</p>
            <div className="grid grid-cols-9 gap-1">
              {POSITION_SHORT.slice(1).map((label, i) => (
                <button key={label} type="button" aria-pressed={pos === i + 1} onClick={() => setPos(pos === i + 1 ? null : i + 1)} className={`${choiceClass(pos === i + 1)} px-0 text-xs`}>
                  {label}
                </button>
              ))}
            </div>
            <label className="block mt-2">
              <span className="block text-xs text-[var(--ink-mute)] mb-1">{result === '失策出塁' ? '失策した守備者（数字）' : '処理した守備者の並び（例 6-3）'}</span>
              <input
                type="text"
                inputMode="numeric"
                value={fielders}
                onChange={(e) => setFielders(e.target.value.replace(/[^1-9-]/g, '').slice(0, 13))}
                className="w-full border border-[var(--line)] rounded-lg px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)]"
              />
            </label>
          </div>
        )}

        {result && (
          <div>
            <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">走者の動き（予想。違えば直す）</p>
            <ul className="space-y-2">
              {participants.map((p) => {
                const current = moves.find((m) => m.from === p.from)?.to ?? 'stay'
                return (
                  <li key={p.from} className="bg-[var(--bg)] border border-[var(--line)] rounded-xl p-2">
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
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center justify-between mt-2">
              <span className="text-sm text-[var(--ink)]">打点</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setRbi(Math.max(0, rbi - 1))} aria-label="打点を減らす" className="w-11 h-11 rounded-lg border border-[var(--line)]">
                  −
                </button>
                <span className="w-6 text-center font-black tabular-nums">{rbi}</span>
                <button type="button" onClick={() => setRbi(Math.min(4, rbi + 1))} aria-label="打点を増やす" className="w-11 h-11 rounded-lg border border-[var(--line)]">
                  ＋
                </button>
              </div>
            </div>
            {!offense && <p className="text-[11px] text-[var(--ink-mute)] mt-1">相手の得点の自責点は、失策・捕逸が絡んだかどうかから自動で付け直します。</p>}
          </div>
        )}

        {error && <p className="text-xs text-[#A3462B]">{error}</p>}
        <button type="button" onClick={save} className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base">
          {editing ? 'この打席を保存する' : 'この位置に打席を入れる'}
        </button>
        {editing && (
          <button type="button" onClick={() => setDeleteOpen(true)} className="w-full text-sm font-bold text-[#A32D2D] min-h-11">
            この打席を削除する
          </button>
        )}
      </SheetFrame>
      <ConfirmDialog
        open={deleteOpen}
        title="この打席を削除しますか？"
        description={<>{title}と、その走者の動きを消します。以降の打席は塁状況などを読み直して整えます。</>}
        confirmLabel="削除する"
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </>
  )
}
