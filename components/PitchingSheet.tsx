'use client'

import { useMemo, useState } from 'react'
import type { GameRecords, PitchingSummaryRow } from '@/lib/gameRecords'
import { computePitchingLines, inningsLabel, pitchersInOrder } from '@/lib/scoring/pitching'
import SheetFrame from './SheetFrame'

type Stat = 'bf' | 'h' | 'r' | 'er' | 'bb' | 'hbp' | 'so' | 'hr'

const STATS: { key: Stat; label: string; short: string }[] = [
  { key: 'bf', label: '打者数', short: '打者' },
  { key: 'h', label: '被安打', short: '安' },
  { key: 'r', label: '失点', short: '失' },
  { key: 'er', label: '自責点', short: '責' },
  { key: 'bb', label: '四球', short: '四' },
  { key: 'hbp', label: '死球', short: '死' },
  { key: 'so', label: '奪三振', short: '三' },
  { key: 'hr', label: '被本塁打', short: '本' },
]

interface Props {
  mode: 'summary' | 'detailed'
  records: GameRecords
  // 相手の得点の合計（失点の合計と合っているかを確かめる）
  opponentRuns: number
  nameOf: (lineupId: string | null) => string
  onSave: (rows: PitchingSummaryRow[]) => void
  onClose: () => void
}

// 投手成績。「投手ごとの合計」は手で入れ、「相手も1打席ずつ」は打席の記録から計算して表示する
export default function PitchingSheet({ mode, records, opponentRuns, nameOf, onSave, onClose }: Props) {
  if (mode === 'detailed') return <ComputedLines records={records} nameOf={nameOf} onClose={onClose} />
  return <SummaryEditor records={records} opponentRuns={opponentRuns} nameOf={nameOf} onSave={onSave} onClose={onClose} />
}

function ComputedLines({ records, nameOf, onClose }: { records: GameRecords; nameOf: (id: string | null) => string; onClose: () => void }) {
  const lines = useMemo(() => computePitchingLines(records.pas, records.events), [records.pas, records.events])
  return (
    <SheetFrame title="投手成績" onClose={onClose}>
      <p className="text-xs text-[var(--ink-mute)]">相手の打席の記録から自動で計算しています。失点は、その走者を塁に出した投手に付けます。</p>
      {lines.length === 0 ? (
        <p className="text-sm text-[var(--ink-sub)] text-center py-4">まだ相手の打席の記録がありません。</p>
      ) : (
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-xs text-[var(--ink)] tabular-nums">
            <thead>
              <tr className="text-[var(--ink-mute)]">
                <th className="text-left font-normal py-1 px-1">投手</th>
                <th className="font-normal px-1">回</th>
                {STATS.map((s) => (
                  <th key={s.key} className="font-normal px-1">
                    {s.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.lineupId} className="border-t border-[var(--line)]">
                  <td className="text-left py-1.5 px-1 max-w-[6rem] truncate">{nameOf(l.lineupId)}</td>
                  <td className="text-center px-1">{inningsLabel(l.outs)}</td>
                  {STATS.map((s) => (
                    <td key={s.key} className="text-center px-1">
                      {l[s.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SheetFrame>
  )
}

function emptyRow(lineupId: string): PitchingSummaryRow {
  return { id: crypto.randomUUID(), lineup_id: lineupId, order_no: 1, outs: 0, bf: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0 }
}

function SummaryEditor({
  records,
  opponentRuns,
  nameOf,
  onSave,
  onClose,
}: {
  records: GameRecords
  opponentRuns: number
  nameOf: (id: string | null) => string
  onSave: (rows: PitchingSummaryRow[]) => void
  onClose: () => void
}) {
  // 投手として出た人（登板順）と、すでに入力した人
  const pitcherIds = useMemo(() => {
    const ids = pitchersInOrder(records.lineups).map((r) => r.id)
    for (const s of [...records.pitchingSummaries].sort((a, b) => a.order_no - b.order_no)) {
      if (!ids.includes(s.lineup_id) && records.lineups.some((r) => r.id === s.lineup_id)) ids.push(s.lineup_id)
    }
    return ids
  }, [records.lineups, records.pitchingSummaries])

  const [rows, setRows] = useState<PitchingSummaryRow[]>(() =>
    pitcherIds.map((id) => records.pitchingSummaries.find((s) => s.lineup_id === id) ?? emptyRow(id))
  )
  const [error, setError] = useState<string | null>(null)

  const totalR = rows.reduce((s, r) => s + r.r, 0)

  function update(i: number, key: Stat | 'outs', value: number) {
    setRows(rows.map((r, j) => (j === i ? { ...r, [key]: Math.max(0, Math.min(999, Math.round(value) || 0)) } : r)))
    setError(null)
  }

  function save() {
    const bad = rows.find((r) => r.er > r.r || r.hr > r.h)
    if (bad) {
      setError(`${nameOf(bad.lineup_id)}: 自責点は失点以下、被本塁打は被安打以下にしてください。`)
      return
    }
    // 何も入れていない投手は保存しない（すでに保存した行は残す）
    const keep = rows.filter((r) => records.pitchingSummaries.some((s) => s.id === r.id) || r.outs > 0 || STATS.some((s) => r[s.key] > 0))
    onSave(keep.map((r) => ({ ...r, order_no: rows.indexOf(r) + 1 })))
    onClose()
  }

  return (
    <SheetFrame title="投手成績" onClose={onClose}>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">
          投手が決まっていません。打順の画面で、守備位置「投」の選手（DH のときは打順の外の投手）を入れてください。
        </p>
      ) : (
        <>
          <p className="text-xs text-[var(--ink-mute)]">登板順に並んでいます。投球回は「＋1/3」でアウト1つずつ増やせます。</p>
          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li key={r.lineup_id} className="border border-[var(--line)] rounded-xl p-3 space-y-3">
                <p className="text-sm font-bold text-[var(--ink)]">
                  {i + 1}. {nameOf(r.lineup_id)}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--ink-sub)] w-12 shrink-0">投球回</span>
                  <button type="button" onClick={() => update(i, 'outs', r.outs - 1)} disabled={r.outs <= 0} aria-label="アウトを1つ減らす" className="w-11 h-11 rounded-lg border border-[var(--line)] disabled:opacity-30">
                    −
                  </button>
                  <span className="min-w-[4.5rem] text-center text-base font-black tabular-nums">{inningsLabel(r.outs)}回</span>
                  <button type="button" onClick={() => update(i, 'outs', r.outs + 1)} aria-label="アウトを1つ増やす" className="h-11 px-2 rounded-lg border border-[var(--line)] text-xs">
                    ＋1/3
                  </button>
                  <button type="button" onClick={() => update(i, 'outs', r.outs + 3)} aria-label="1回増やす" className="h-11 px-2 rounded-lg border border-[var(--line)] text-xs">
                    ＋1回
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {STATS.map((s) => (
                    <label key={s.key} className="block">
                      <span className="block text-[11px] text-[var(--ink-sub)] mb-0.5">{s.label}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={String(r[s.key])}
                        onChange={(e) => update(i, s.key, Number(e.target.value.replace(/[^0-9]/g, '')))}
                        onFocus={(e) => e.target.select()}
                        className="w-full border border-[var(--line)] rounded-lg px-2 py-2 text-sm text-center bg-[var(--surface)] text-[var(--ink)]"
                      />
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {totalR !== opponentRuns && (
            <p className="text-xs text-[#9A6B00] bg-[#FFF4D6] border border-[#F0DDA0] rounded-lg px-3 py-2">
              失点の合計（{totalR}点）と相手の得点の合計（{opponentRuns}点）が合っていません。このまま保存もできます。
            </p>
          )}
          {error && <p className="text-xs text-[#A3462B]">{error}</p>}
          <button type="button" onClick={save} className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base">
            保存する
          </button>
        </>
      )}
    </SheetFrame>
  )
}
