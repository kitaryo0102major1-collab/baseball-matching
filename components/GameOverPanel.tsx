'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { GameOver } from '@/lib/scoring/state'

const PROMO_KEY = 'hide_game_end_team_promo'

const REASON_LABELS: Record<GameOver['reason'], string> = {
  regulation: '予定の回が終わりました',
  walkoff: 'サヨナラで試合終了',
  not_needed: '後攻がリードしているため、最終回の裏は行いません',
  manual: '途中で試合を終えました',
}

interface Props {
  over: GameOver
  ourName: string
  opponentName: string
  score: { our: number; opponent: number }
  scheduledInnings: number
  infoHref: string
  isGuest: boolean
  // 同点で予定の回が終わったとき、1回延ばして続ける
  onExtend: () => void
  // 時間切れ・コールドで終えた試合を続ける
  onResume: () => void
}

// 試合が終わったときの「お疲れさまでした」画面
export default function GameOverPanel({ over, ourName, opponentName, score, scheduledInnings, infoHref, isGuest, onExtend, onResume }: Props) {
  const [showPromo, setShowPromo] = useState(false)

  useEffect(() => {
    if (!isGuest) return
    try {
      setShowPromo(window.localStorage.getItem(PROMO_KEY) !== '1')
    } catch {
      setShowPromo(true)
    }
  }, [isGuest])

  function hidePromo() {
    setShowPromo(false)
    try {
      window.localStorage.setItem(PROMO_KEY, '1')
    } catch {
      // 閉じた状態はこの画面の間だけ保つ
    }
  }

  const result = score.our > score.opponent ? '勝ち' : score.our < score.opponent ? '負け' : '引き分け'

  return (
    <section className="mt-4 space-y-4">
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 text-center space-y-3">
        <p className="text-lg font-black text-[var(--ink)]">お疲れさまでした！</p>
        <p className="text-xs text-[var(--ink-mute)]">{REASON_LABELS[over.reason]}</p>
        <div className="flex items-center justify-center gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[var(--ink-sub)] truncate max-w-[8rem]">{ourName}</p>
            <p className="text-4xl font-black text-[var(--ink)] tabular-nums">{score.our}</p>
          </div>
          <span className="text-xl text-[var(--ink-mute)]">-</span>
          <div className="min-w-0">
            <p className="text-xs text-[var(--ink-sub)] truncate max-w-[8rem]">{opponentName}</p>
            <p className="text-4xl font-black text-[var(--ink)] tabular-nums">{score.opponent}</p>
          </div>
        </div>
        <p className="text-sm font-bold text-[var(--ink-sub)]">{result}</p>

        <Link href={infoHref} className="block bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm">
          試合情報の画面へ
        </Link>
        {over.reason === 'regulation' && over.tied && (
          <button type="button" onClick={onExtend} className="w-full min-h-11 border border-[var(--line)] rounded-xl text-sm font-bold text-[var(--ink)]">
            延長する（{scheduledInnings + 1}回まで）
          </button>
        )}
        {over.reason === 'manual' && (
          <button type="button" onClick={onResume} className="w-full min-h-11 border border-[var(--line)] rounded-xl text-sm font-bold text-[var(--ink)]">
            試合を再開する
          </button>
        )}
        <p className="text-xs text-[var(--ink-mute)]">スコアページと試合の確定は、もうすぐ使えるようになります。</p>
      </div>

      {showPromo && (
        <div className="flex items-start gap-3 bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-xl px-4 py-3">
          <div className="flex-1 space-y-2">
            <p className="text-xs text-[var(--ink-sub)] leading-relaxed">チーム登録すると、この試合を成績として残せます。</p>
            <Link href="/login" className="inline-block text-xs font-bold text-[var(--green)] underline">
              Googleでチーム登録（無料）
            </Link>
          </div>
          <button type="button" onClick={hidePromo} aria-label="案内を閉じる" className="shrink-0 text-[var(--ink-mute)] text-sm w-8 h-8 -m-1">
            ×
          </button>
        </div>
      )}
    </section>
  )
}
