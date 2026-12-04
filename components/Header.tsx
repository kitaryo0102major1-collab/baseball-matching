'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Logo from './Logo'
import HeaderAccount from './HeaderAccount'
import { isGuestScorePath, isTeamScorePath } from '@/lib/scoreNav'

const navClass = (active: boolean) =>
  `text-sm px-3 py-1.5 rounded-md transition-colors whitespace-nowrap ${
    active ? 'bg-[var(--green-bg)] text-[var(--green)] font-medium' : 'text-[var(--ink-sub)] hover:text-[var(--green)]'
  }`

export default function Header() {
  const pathname = usePathname()

  return (
    <header className="bg-[var(--surface)] border-b border-[var(--line)] sticky top-0 z-50">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg text-[var(--green)]">
          <Logo />
          <span className="hidden sm:block">草野球マッチ</span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
        {/* スコア: 未ログインはゲストのスコア（スマホでも出す）、ログイン中はチームの試合（スマホは下部タブにあるので PC だけ）。
            出し分けは表示前に付く data-auth（app/globals.css）で、ちらつかない */}
        <Link href="/scores" className={`auth-guest-only ${navClass(isGuestScorePath(pathname))}`}>
          スコア
        </Link>
        <nav className="hidden sm:flex items-center gap-3">
          <Link href="/mypage/games" className={`auth-member-only ${navClass(isTeamScorePath(pathname))}`}>
            スコア
          </Link>
          <Link
            href="/posts"
            className={`text-sm px-3 py-1.5 rounded-md transition-colors ${
              pathname === '/posts'
                ? 'bg-[var(--green-bg)] text-[var(--green)] font-medium'
                : 'text-[var(--ink-sub)] hover:text-[var(--green)]'
            }`}
          >
            募集を探す
          </Link>
          <Link
            href="/teams"
            className={`text-sm px-3 py-1.5 rounded-md transition-colors ${
              pathname === '/teams' || pathname.startsWith('/teams/')
                ? 'bg-[var(--green-bg)] text-[var(--green)] font-medium'
                : 'text-[var(--ink-sub)] hover:text-[var(--green)]'
            }`}
          >
            チームを探す
          </Link>
          <Link
            href="/posts/new"
            className={`text-sm px-4 py-1.5 rounded-md font-medium transition-colors ${
              pathname === '/posts/new'
                ? 'bg-[var(--green-bg)] text-[var(--green)]'
                : 'bg-[var(--green)] hover:opacity-90 text-white'
            }`}
          >
            募集する
          </Link>
        </nav>
        <HeaderAccount />
        </div>
      </div>
    </header>
  )
}
