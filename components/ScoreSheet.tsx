'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { GameRecords } from '@/lib/gameRecords'
import { gameDateLabel } from '@/lib/games'
import { computeBoxScore, type BattingLine } from '@/lib/scoring/boxscore'
import { inningsLabel } from '@/lib/scoring/pitching'
import { computeGameState, type ScoringGame } from '@/lib/scoring/state'
import type { Game } from '@/lib/types'
import ConfirmDialog from './ConfirmDialog'
import ConfirmGameSheet from './ConfirmGameSheet'
import PlateEditSheet from './PlateEditSheet'

const PROMO_KEY = 'hide_confirm_team_promo'
const DECISION_LABELS = { W: '勝', L: '敗', S: 'S', H: 'H' } as const

interface Props {
  game: Pick<Game, 'game_date' | 'game_type' | 'tournament_name' | 'venue' | 'batting_first' | 'lineup_size' | 'defense_mode'>
  ourName: string
  opponentName: string
  records: GameRecords
  nameOf: (lineupId: string | null) => string
  // 編集できる人だけ（commit がなければ閲覧だけ）
  commit?: (next: Partial<GameRecords>) => void
  inputHref?: string
  lineupHref?: string
  isGuest?: boolean
  statusSlot?: React.ReactNode
}

const TH = 'px-2 py-1.5 font-normal text-[var(--ink-mute)] whitespace-nowrap'
const TD = 'px-2 py-1.5 text-center tabular-nums whitespace-nowrap'
// 横にスクロールしても選手名の列は残す
const STICKY = 'sticky left-0 z-10 bg-[var(--surface)]'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-3 space-y-2">
      <h2 className="text-sm font-bold text-[var(--ink)] px-1">{title}</h2>
      {children}
    </section>
  )
}

// スコアページ（スコアボード・打撃・投手）。チーム・ゲスト・閲覧だけ、共通
export default function ScoreSheet({ game, ourName, opponentName, records, nameOf, commit, inputHref, lineupHref, isGuest, statusSlot }: Props) {
  const editable = !!commit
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
  const state = useMemo(() => computeGameState(scoringGame, records.lineups, records.pas, records.events), [scoringGame, records])
  const box = useMemo(
    () => computeBoxScore({ game: scoringGame, rows: records.lineups, pas: records.pas, events: records.events, summaries: records.pitchingSummaries }),
    [scoringGame, records]
  )

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [reopenFor, setReopenFor] = useState<null | (() => void)>(null)
  const [plateMenu, setPlateMenu] = useState<string | null>(null)
  const [plateEdit, setPlateEdit] = useState<{ paId: string; mode: 'edit' | 'insert' } | null>(null)
  const [showPromo, setShowPromo] = useState(false)

  useEffect(() => {
    if (!isGuest || records.status !== '確定') return
    try {
      setShowPromo(window.localStorage.getItem(PROMO_KEY) !== '1')
    } catch {
      setShowPromo(true)
    }
  }, [isGuest, records.status])

  const confirmed = records.status === '確定'
  // 相手の打者の名前（なければ「◯番」）。打撃の表では打順の数字を別に出すので、名前だけ
  const opponentName_ = (slot: number | null) => records.opponentLineup[(slot ?? 0) - 1]?.trim() || ''
  const opponentLabel = (slot: number | null) => (!slot ? '相手' : opponentName_(slot) || `${slot}番`)
  const score = state.score
  const result =
    records.endReason === '没収'
      ? records.forfeitResult
      : score.our > score.opponent
        ? '勝ち'
        : score.our < score.opponent
          ? '負け'
          : '引き分け'
  const decisionOf = (lineupId: string) =>
    records.pitchingDecisions
      .filter((d) => d.lineup_id === lineupId)
      .map((d) => DECISION_LABELS[d.decision])
      .join('')

  // 確定した試合を直すときは、先に入力中へ戻す
  function guardEdit(action: () => void) {
    if (!commit) return
    if (confirmed) setReopenFor(() => action)
    else action()
  }

  const [topName, bottomName] = box.line.ourIsTop ? [ourName, opponentName] : [opponentName, ourName]
  const inningCols = Array.from({ length: box.line.innings }, (_, i) => i + 1)

  const battingTable = (lines: BattingLine[], ours: boolean) => (
    <div className="overflow-x-auto -mx-3">
      <table className="text-xs text-[var(--ink)] border-separate border-spacing-0 min-w-full">
        <thead>
          <tr>
            <th className={`${TH} ${STICKY} text-left`}>{ours ? '選手' : '打者'}</th>
            {['打数', '安打', '打点', '得点', '三振', '四球', '盗塁', ...(ours ? ['失策'] : [])].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
            {inningCols.map((i) => (
              <th key={i} className={TH}>
                {i}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className="border-t border-[var(--line)]">
              <td className={`${STICKY} px-2 py-1.5 text-left whitespace-nowrap border-t border-[var(--line)] max-w-[9rem]`}>
                <span className={`block truncate ${l.sub ? 'pl-3 text-[var(--ink-sub)]' : 'font-bold'}`}>
                  {!l.sub && <span className="text-[var(--ink-mute)] font-normal mr-1">{l.slot}</span>}
                  {l.sub && l.entryLabel && <span className="text-[10px] text-[var(--ink-mute)] mr-1">{l.entryLabel}</span>}
                  {ours ? nameOf(l.lineupId) : opponentName_(l.opponentSlot) || '—'}
                </span>
              </td>
              {[l.ab, l.h, l.rbi, l.r, l.so, l.bb, l.sb, ...(ours ? [l.e] : [])].map((v, i) => (
                <td key={i} className={`${TD} border-t border-[var(--line)]`}>
                  {v}
                </td>
              ))}
              {inningCols.map((inning) => (
                <td key={inning} className={`${TD} border-t border-[var(--line)]`}>
                  <span className="flex flex-col gap-0.5">
                    {l.plates
                      .filter((p) => p.inning === inning)
                      .map((p) =>
                        editable ? (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPlateMenu(p.id)}
                            className="underline decoration-dotted underline-offset-2 min-h-7 px-1 rounded hover:bg-[var(--green-bg)]"
                          >
                            {p.label}
                          </button>
                        ) : (
                          <span key={p.id}>{p.label}</span>
                        )
                      )}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* 上部: 試合の情報と結果 */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="text-xs text-[var(--ink-sub)] space-y-0.5 min-w-0">
            <p>
              {game.game_date.slice(0, 4)}年 {gameDateLabel(game.game_date)}・{game.game_type}
              {game.game_type === '公式戦' && game.tournament_name ? `（${game.tournament_name}）` : ''}
            </p>
            {game.venue && <p className="truncate">{game.venue}</p>}
          </div>
          <span
            className={`shrink-0 text-[11px] font-bold rounded-full px-2 py-0.5 border ${
              confirmed ? 'text-[var(--green)] bg-[var(--green-bg)] border-[var(--green)]/30' : 'text-[#9A6B00] bg-[#FFF4D6] border-[#F0DDA0]'
            }`}
          >
            {confirmed ? '確定' : '入力中'}
          </span>
        </div>
        <div className="flex items-center justify-center gap-3 text-center">
          <p className="flex-1 min-w-0 text-sm font-bold text-[var(--ink)] truncate text-right">{ourName}</p>
          <p className="text-3xl font-black text-[var(--ink)] tabular-nums shrink-0">
            {score.our} - {score.opponent}
          </p>
          <p className="flex-1 min-w-0 text-sm font-bold text-[var(--ink)] truncate text-left">{opponentName}</p>
        </div>
        <p className="text-center text-sm">
          {confirmed && result && <span className="font-black text-[var(--ink)]">{result}</span>}
          {records.endReason !== '通常' && <span className="ml-2 text-xs text-[var(--ink-sub)]">（{records.endReason}）</span>}
          {!confirmed && !state.over && <span className="text-xs text-[var(--ink-mute)]">試合中（{state.inning}回{state.top ? '表' : '裏'}）</span>}
        </p>
        {statusSlot && <div className="text-right">{statusSlot}</div>}

        {editable && (
          <div className="grid grid-cols-2 gap-2">
            {inputHref && (
              <button
                type="button"
                onClick={() => guardEdit(() => window.location.assign(inputHref))}
                className="min-h-11 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink)]"
              >
                打席を入力・修正
              </button>
            )}
            {confirmed ? (
              <button
                type="button"
                onClick={() => guardEdit(() => undefined)}
                className="min-h-11 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink)]"
              >
                確定を取り消して修正
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmOpen(true)} className="min-h-11 rounded-xl bg-[var(--green)] text-white text-sm font-bold">
                確定する
              </button>
            )}
          </div>
        )}
        {editable && lineupHref && (
          <button type="button" onClick={() => guardEdit(() => window.location.assign(lineupHref))} className="w-full text-xs text-[var(--green)] underline min-h-9">
            打順と交代
          </button>
        )}
      </section>

      {showPromo && (
        <div className="flex items-start gap-3 bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-xl px-4 py-3">
          <div className="flex-1 space-y-2">
            <p className="text-sm text-[var(--ink)] leading-relaxed">この試合をチームの成績として残しましょう。</p>
            <Link href="/login" className="inline-block text-xs font-bold text-[var(--green)] underline">
              Googleでチーム登録（無料）
            </Link>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowPromo(false)
              try {
                window.localStorage.setItem(PROMO_KEY, '1')
              } catch {
                // 閉じた状態はこの画面の間だけ保つ
              }
            }}
            aria-label="案内を閉じる"
            className="shrink-0 text-[var(--ink-mute)] text-sm w-8 h-8 -m-1"
          >
            ×
          </button>
        </div>
      )}

      <Section title="スコアボード">
        <div className="overflow-x-auto -mx-3">
          <table className="text-xs text-[var(--ink)] border-separate border-spacing-0 min-w-full">
            <thead>
              <tr>
                <th className={`${TH} ${STICKY} text-left`}>チーム</th>
                {inningCols.map((i) => (
                  <th key={i} className={TH}>
                    {i}
                  </th>
                ))}
                <th className={`${TH} font-bold`}>計</th>
                <th className={TH}>安</th>
                <th className={TH}>失</th>
              </tr>
            </thead>
            <tbody>
              {[
                { name: topName, runs: box.line.top, totals: box.line.topTotals },
                { name: bottomName, runs: box.line.bottom, totals: box.line.bottomTotals },
              ].map((r) => (
                <tr key={r.name}>
                  <td className={`${STICKY} px-2 py-2 font-bold whitespace-nowrap border-t border-[var(--line)] max-w-[8rem] truncate`}>{r.name}</td>
                  {r.runs.map((v, i) => (
                    <td key={i} className={`${TD} border-t border-[var(--line)]`}>
                      {v}
                    </td>
                  ))}
                  <td className={`${TD} border-t border-[var(--line)] font-black`}>{r.totals.r}</td>
                  <td className={`${TD} border-t border-[var(--line)]`}>{r.totals.h}</td>
                  <td className={`${TD} border-t border-[var(--line)]`}>{r.totals.e}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`打撃（${ourName}）`}>
        {box.ourBatting.length === 0 ? <p className="text-xs text-[var(--ink-mute)] px-1">打順がまだありません。</p> : battingTable(box.ourBatting, true)}
        {editable && box.ourBatting.some((l) => l.plates.length) && <p className="text-[11px] text-[var(--ink-mute)] px-1">打席の結果を押すと、修正・削除・その前への挿入ができます。</p>}
      </Section>

      <Section title={`投手（${ourName}）`}>
        {box.pitching.length === 0 ? (
          <p className="text-xs text-[var(--ink-mute)] px-1">投手成績はまだありません。</p>
        ) : (
          <div className="overflow-x-auto -mx-3">
            <table className="text-xs text-[var(--ink)] border-separate border-spacing-0 min-w-full">
              <thead>
                <tr>
                  <th className={`${TH} ${STICKY} text-left`}>投手</th>
                  {['', '回', '打者', '安', '本', '三振', '四球', '死球', '失点', '自責'].map((h, i) => (
                    <th key={i} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {box.pitching.map((p) => (
                  <tr key={p.lineupId}>
                    <td className={`${STICKY} px-2 py-1.5 font-bold whitespace-nowrap border-t border-[var(--line)] max-w-[9rem] truncate`}>{nameOf(p.lineupId)}</td>
                    <td className={`${TD} border-t border-[var(--line)] font-bold text-[var(--green)]`}>{decisionOf(p.lineupId)}</td>
                    {[inningsLabel(p.outs), p.bf, p.h, p.hr, p.so, p.bb, p.hbp, p.r, p.er].map((v, i) => (
                      <td key={i} className={`${TD} border-t border-[var(--line)]`}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {box.opponentBatting && (
        <Section title={`打撃（${opponentName}）`}>{battingTable(box.opponentBatting, false)}</Section>
      )}

      {/* 打席を押したとき: 修正・削除・その前に挿入 */}
      {plateMenu && (
        <ConfirmMenu
          onEdit={() => {
            const id = plateMenu
            setPlateMenu(null)
            guardEdit(() => setPlateEdit({ paId: id, mode: 'edit' }))
          }}
          onInsert={() => {
            const id = plateMenu
            setPlateMenu(null)
            guardEdit(() => setPlateEdit({ paId: id, mode: 'insert' }))
          }}
          onClose={() => setPlateMenu(null)}
        />
      )}

      {plateEdit && commit && (
        <PlateEditSheet
          game={scoringGame}
          records={records}
          paId={plateEdit.paId}
          mode={plateEdit.mode}
          nameOf={nameOf}
          opponentLabel={opponentLabel}
          onSave={(next) => commit(next)}
          onClose={() => setPlateEdit(null)}
        />
      )}

      {confirmOpen && commit && (
        <ConfirmGameSheet
          game={scoringGame}
          records={records}
          score={score}
          nameOf={nameOf}
          onConfirm={(next) => {
            commit(next)
            setConfirmOpen(false)
          }}
          onClose={() => setConfirmOpen(false)}
        />
      )}

      <ConfirmDialog
        open={!!reopenFor}
        title="入力中に戻して修正しますか？"
        description="確定を取り消して「入力中」に戻します。修正が終わったら、もう一度「確定する」を押してください。"
        confirmLabel="入力中に戻す"
        onConfirm={() => {
          const action = reopenFor
          commit?.({ status: '入力中' })
          setReopenFor(null)
          action?.()
        }}
        onClose={() => setReopenFor(null)}
      />
    </div>
  )
}

// 打席を押したときの選択（修正・前に挿入）
function ConfirmMenu({ onEdit, onInsert, onClose }: { onEdit: () => void; onInsert: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="打席の修正"
        className="relative w-full sm:max-w-sm bg-[var(--surface)] rounded-t-2xl sm:rounded-2xl border border-[var(--line)] p-4 pb-8 sm:pb-4 space-y-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={onEdit} className="w-full min-h-12 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink)]">
          この打席を修正・削除する
        </button>
        <button type="button" onClick={onInsert} className="w-full min-h-12 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink)]">
          この打席の前に打席を入れる
        </button>
        <button type="button" onClick={onClose} className="w-full min-h-11 text-sm text-[var(--ink-mute)]">
          閉じる
        </button>
      </div>
    </div>
  )
}
