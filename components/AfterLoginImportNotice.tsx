'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { JUST_LOGGED_IN_COOKIE } from '@/lib/loginNotice'
import { useMyTeams } from '@/lib/useMyTeams'
import ImportableGamesBanner from './ImportableGamesBanner'

// チームホームと試合一覧は、ページの上部に同じ案内を出している
const PAGES_WITH_BANNER = ['/', '/mypage/games', '/mypage/games/import']

// ログイン直後（/auth/callback が付けた印があるとき）に、取り込める試合があれば1回だけ案内を出す
export default function AfterLoginImportNotice() {
  const pathname = usePathname()
  const [justLoggedIn, setJustLoggedIn] = useState(false)

  useEffect(() => {
    if (!document.cookie.split('; ').some((c) => c === `${JUST_LOGGED_IN_COOKIE}=1`)) return
    document.cookie = `${JUST_LOGGED_IN_COOKIE}=; path=/; max-age=0; samesite=lax`
    if (!PAGES_WITH_BANNER.includes(pathname)) setJustLoggedIn(true)
  }, [pathname])

  if (!justLoggedIn) return null
  return <Notice onClose={() => setJustLoggedIn(false)} />
}

// 管理チームがあるときだけ出す
function Notice({ onClose }: { onClose: () => void }) {
  const myTeams = useMyTeams()
  if (myTeams.status !== 'member' || myTeams.teams.length === 0) return null
  return (
    <div className="max-w-2xl w-full mx-auto px-4 pt-3">
      <ImportableGamesBanner onClose={onClose} />
    </div>
  )
}
