'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { isTeamScorePath } from '@/lib/scoreNav'

interface Tab {
  href: string
  label: string
  icon: string
  // ログイン状態で出し分けるタブ（app/globals.css の .auth-member-only / .auth-guest-only）。
  // 表示前に付く <html data-auth> で CSS が出し分けるので、ログイン中でも「チーム」が一瞬見えることはない
  className?: string
  // 今いるページのタブか（なければ href と同じパス）
  isActive?: (pathname: string) => boolean
}

const TABS: Tab[] = [
  {
    href: '/',
    label: 'ホーム',
    icon: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
  },
  {
    href: '/posts',
    label: '募集一覧',
    icon: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  },
  {
    href: '/teams',
    label: 'チーム',
    icon: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
    className: 'auth-guest-only',
  },
  {
    // ログイン中は「チーム」の代わりにスコア（チームの試合一覧）。チーム一覧へはヘッダーとチームホームから
    href: '/mypage/games',
    label: 'スコア',
    icon: 'M4 3h16v18H4zM4 9h16M4 15h16M10 3v18',
    className: 'auth-member-only',
    isActive: isTeamScorePath,
  },
  {
    href: '/mypage',
    label: 'マイページ',
    icon: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    className: 'auth-member-only',
  },
  {
    href: '/login',
    label: 'ログイン',
    icon: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
    className: 'auth-guest-only',
  },
]

// タブバーを出すページ（ログインページでは出さない）
const TAB_BAR_PATHS = ['/', '/posts', '/teams', '/mypage']

// スコアのページにも出す。ただし打席入力・打順の画面は下に固定のボタンがあるので出さない
function showsTabBar(pathname: string) {
  if (TAB_BAR_PATHS.includes(pathname)) return true
  return isTeamScorePath(pathname) && !/\/(input|lineup)$/.test(pathname)
}

export default function BottomTabBar() {
  const pathname = usePathname()

  // 最初の判定は app/layout.tsx の先頭スクリプト（Cookie）。ログアウトなど表示後の変化はここで反映する
  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((_event, session) => {
      document.documentElement.dataset.auth = session ? 'in' : 'out'
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!showsTabBar(pathname)) return null

  return (
    <>
      {/* 固定バーに隠れないためのスペーサー */}
      <div className="h-16 sm:hidden" />

      <nav
        aria-label="メインメニュー"
        className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-[var(--surface)] border-t border-[var(--line)]"
      >
        <div className="grid grid-cols-4 h-16">
          {TABS.map((tab) => {
            const active = tab.isActive ? tab.isActive(pathname) : tab.href === pathname
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-w-0 text-[11px] ${
                  active ? 'font-bold text-[var(--green)]' : 'font-medium text-[var(--ink-mute)]'
                } ${tab.className ?? ''}`}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={active ? 2.4 : 1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d={tab.icon} />
                </svg>
                <span className="whitespace-nowrap">{tab.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
