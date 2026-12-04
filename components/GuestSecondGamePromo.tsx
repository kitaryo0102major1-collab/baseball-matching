'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { readGuestGames } from '@/lib/guestGames'

const PROMO_KEY = 'hide_second_game_team_promo'

// 2試合目を記録するときの案内（docs/score-spec.md「7. チーム登録への案内」の4）。
// この端末で記録した試合が1つ以上あれば出す。閉じたらこの端末では出さない
export default function GuestSecondGamePromo() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    try {
      setShow(readGuestGames().length > 0 && window.localStorage.getItem(PROMO_KEY) !== '1')
    } catch {
      setShow(false)
    }
  }, [])

  if (!show) return null

  return (
    <div className="flex items-start gap-3 bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-xl px-4 py-3">
      <div className="flex-1 space-y-2">
        <p className="text-sm text-[var(--ink)] leading-relaxed">チーム登録すると、2試合分の通算成績が見られます</p>
        <Link
          href="/login"
          className="inline-flex items-center min-h-9 px-3 rounded-lg border border-[var(--green)]/40 bg-[var(--surface)] text-xs font-bold text-[var(--green)]"
        >
          Googleでチーム登録（無料）
        </Link>
      </div>
      <button
        type="button"
        onClick={() => {
          setShow(false)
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
  )
}
