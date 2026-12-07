'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { listImportableGames } from '@/lib/guestImport'

interface Props {
  // ログイン直後の案内のように閉じられる表示にするとき
  onClose?: () => void
  className?: string
}

// 「この端末に取り込める試合が◯件あります」。端末にゲストの試合がなければ何も出さない（通信もしない）
export default function ImportableGamesBanner({ onClose, className = '' }: Props) {
  const [count, setCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    listImportableGames()
      .then((games) => {
        if (!cancelled) setCount(games.length)
      })
      .catch(() => {
        // 案内なので、読めなければ出さない
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (count === 0) return null

  return (
    <div
      className={`flex items-center gap-2 bg-[var(--green-bg)] border border-[var(--green)]/30 rounded-2xl pl-4 pr-2 py-2 ${className}`}
      role="status"
    >
      <Link href="/mypage/games/import" className="flex-1 min-w-0 py-1.5 text-sm font-bold text-[var(--green)] hover:underline">
        この端末に取り込める試合が{count}件あります →
      </Link>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="案内を閉じる"
          className="shrink-0 w-9 h-9 rounded-full text-[var(--ink-mute)] hover:bg-[var(--surface)] text-lg leading-none"
        >
          ×
        </button>
      )}
    </div>
  )
}
