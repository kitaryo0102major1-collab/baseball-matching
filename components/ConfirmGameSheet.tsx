'use client'

import { useMemo, useState } from 'react'
import type { GameRecords, PitchingDecisionRow } from '@/lib/gameRecords'
import { suggestDecisions } from '@/lib/scoring/decisions'
import { computePitchingLines, pitchersInOrder } from '@/lib/scoring/pitching'
import type { EndReason, ScoringGame } from '@/lib/scoring/state'
import SheetFrame from './SheetFrame'

const END_REASONS: EndReason[] = ['通常', '時間切れ', 'コールド', '没収']
const DECISION_LABELS = { W: '勝', L: '敗', S: 'S', H: 'H' } as const

function choiceClass(active: boolean) {
  return `min-h-11 rounded-xl border text-sm px-2 transition-colors ${
    active ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]' : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
  }`
}

interface Props {
  game: ScoringGame
  records: GameRecords
  score: { our: number; opponent: number }
  nameOf: (lineupId: string | null) => string
  onConfirm: (next: Pick<GameRecords, 'status' | 'endReason' | 'forfeitResult' | 'pitchingDecisions'>) => void
  onClose: () => void
}

// 試合の確定: 終わり方・勝敗（没収だけ手で）・投手の勝敗S（候補を自動で出し、選び直せる）
export default function ConfirmGameSheet({ game, records, score, nameOf, onConfirm, onClose }: Props) {
  const [endReason, setEndReason] = useState<EndReason>(records.endReason ?? '通常')
  const [forfeit, setForfeit] = useState<'勝ち' | '負け' | null>(records.forfeitResult)
  const [error, setError] = useState<string | null>(null)

  // 投手として出た人（打順の画面の投手、投手成績を入れた人、打席の記録に出てくる投手）
  const pitchers = useMemo(() => {
    const ids = pitchersInOrder(records.lineups).map((r) => r.id)
    for (const s of records.pitchingSummaries) if (!ids.includes(s.lineup_id)) ids.push(s.lineup_id)
    for (const l of computePitchingLines(records.pas, records.events)) if (!ids.includes(l.lineupId)) ids.push(l.lineupId)
    return ids
  }, [records])

  const suggestion = useMemo(
    () =>
      suggestDecisions({
        game: { ...game, end_reason: endReason },
        rows: records.lineups,
        pas: records.pas,
        events: records.events,
        summaries: records.pitchingSummaries,
      }),
    [game, endReason, records]
  )

  // すでに入れた勝敗があればそれを、なければ候補を初期値にする
  const initial = useMemo(() => {
    const from = (d: 'W' | 'L' | 'S') => records.pitchingDecisions.find((x) => x.decision === d)?.lineup_id ?? null
    if (records.pitchingDecisions.length > 0) {
      return { W: from('W'), L: from('L'), S: from('S'), H: records.pitchingDecisions.filter((x) => x.decision === 'H').map((x) => x.lineup_id) }
    }
    return suggestion
  }, [records.pitchingDecisions, suggestion])
  const [W, setW] = useState<string | null>(initial.W)
  const [L, setL] = useState<string | null>(initial.L)
  const [S, setS] = useState<string | null>(initial.S)
  const [H, setH] = useState<string[]>(initial.H)

  const result =
    endReason === '没収' ? forfeit ?? '（選んでください）' : score.our > score.opponent ? '勝ち' : score.our < score.opponent ? '負け' : '引き分け'

  function applySuggestion() {
    setW(suggestion.W)
    setL(suggestion.L)
    setS(suggestion.S)
    setH(suggestion.H)
  }

  function confirm() {
    if (endReason === '没収' && !forfeit) {
      setError('没収試合の勝ち負けを選んでください。')
      return
    }
    const picked = [W, L, S, ...H].filter((x): x is string => !!x)
    if (new Set(picked).size !== picked.length) {
      setError('同じ投手に2つの記録（勝・敗・S・H）は付けられません。')
      return
    }
    const rows: PitchingDecisionRow[] = [
      ...(W ? [{ id: crypto.randomUUID(), lineup_id: W, decision: 'W' as const }] : []),
      ...(L ? [{ id: crypto.randomUUID(), lineup_id: L, decision: 'L' as const }] : []),
      ...(S ? [{ id: crypto.randomUUID(), lineup_id: S, decision: 'S' as const }] : []),
      ...H.map((id) => ({ id: crypto.randomUUID(), lineup_id: id, decision: 'H' as const })),
    ]
    onConfirm({ status: '確定', endReason, forfeitResult: endReason === '没収' ? forfeit : null, pitchingDecisions: rows })
  }

  const picker = (label: string, value: string | null, set: (v: string | null) => void) => (
    <label className="flex items-center gap-3">
      <span className="w-8 shrink-0 text-sm font-black text-[var(--ink)]">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => set(e.target.value || null)}
        className="flex-1 min-h-11 border border-[var(--line)] rounded-lg px-2 text-sm bg-[var(--surface)] text-[var(--ink)]"
      >
        <option value="">なし</option>
        {pitchers.map((id) => (
          <option key={id} value={id}>
            {nameOf(id)}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <SheetFrame title="試合を確定する" onClose={onClose}>
      <div>
        <p className="text-xs font-bold text-[var(--ink-mute)] mb-1.5">終わり方</p>
        <div className="grid grid-cols-4 gap-2">
          {END_REASONS.map((r) => (
            <button key={r} type="button" aria-pressed={endReason === r} onClick={() => setEndReason(r)} className={choiceClass(endReason === r)}>
              {r}
            </button>
          ))}
        </div>
        {endReason === '没収' && (
          <div className="mt-3">
            <p className="text-xs text-[var(--ink-sub)] mb-1.5">没収試合の結果（自チームから見て）</p>
            <div className="grid grid-cols-2 gap-2">
              {(['勝ち', '負け'] as const).map((r) => (
                <button key={r} type="button" aria-pressed={forfeit === r} onClick={() => setForfeit(r)} className={choiceClass(forfeit === r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-[var(--bg)] rounded-xl p-3 text-center">
        <p className="text-xs text-[var(--ink-mute)]">結果</p>
        <p className="text-lg font-black text-[var(--ink)]">
          {score.our} - {score.opponent}　{result}
        </p>
        {endReason !== '没収' && <p className="text-[11px] text-[var(--ink-mute)]">勝敗は得点から決まります（同点は引き分け）</p>}
      </div>

      {endReason !== '没収' && (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-bold text-[var(--ink-mute)]">投手の勝・敗・S・H</p>
            <button type="button" onClick={applySuggestion} className="text-xs text-[var(--green)] underline min-h-9">
              候補に戻す
            </button>
          </div>
          {pitchers.length === 0 ? (
            <p className="text-xs text-[var(--ink-mute)]">投手の記録がありません。</p>
          ) : (
            <>
              {picker(DECISION_LABELS.W, W, setW)}
              {picker(DECISION_LABELS.L, L, setL)}
              {picker(DECISION_LABELS.S, S, setS)}
              <div className="flex items-start gap-3">
                <span className="w-8 shrink-0 text-sm font-black text-[var(--ink)] pt-2.5">H</span>
                <div className="flex-1 flex flex-wrap gap-2">
                  {pitchers.map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={H.includes(id)}
                      onClick={() => setH(H.includes(id) ? H.filter((x) => x !== id) : [...H, id])}
                      className={`${choiceClass(H.includes(id))} px-3`}
                    >
                      {nameOf(id)}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-mute)] leading-relaxed">
                候補は得点経過から出しています（勝: 勝ち越したときの投手、敗: 決勝点を許した投手、S: 最後に投げてリードを守った投手）。違えば選び直してください。
              </p>
            </>
          )}
        </div>
      )}

      {error && <p className="text-xs text-[#A3462B]">{error}</p>}
      <button type="button" onClick={confirm} className="w-full bg-[var(--green)] text-white font-bold min-h-12 rounded-xl text-base">
        確定する
      </button>
      <p className="text-xs text-[var(--ink-mute)] text-center">確定した試合だけが成績の集計に入ります。確定後も修正できます。</p>
    </SheetFrame>
  )
}
