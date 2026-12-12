import Link from 'next/link'
import { publicTeamPaths } from '@/lib/publicTeam'
import type { TeamProfile } from '@/lib/types'
import Breadcrumbs, { type Crumb } from './Breadcrumbs'
import TeamAvatar from './TeamAvatar'

// 成績を公開しているチームの公開ページ（試合・成績・選手）の上部。チーム名と、試合一覧・成績の切替
export default function PublicTeamHeader({
  team,
  current,
  title,
  crumbs,
}: {
  team: TeamProfile
  // 今のページ（試合一覧・成績なら下線を引く。試合・選手のページはどちらでもない）
  current: 'games' | 'stats' | null
  title: string
  // パンくず（構造化データの BreadcrumbList と同じ並び。lib/publicTeamJsonLd.ts の publicTeamCrumbs）
  crumbs: Crumb[]
}) {
  const paths = publicTeamPaths(team.id)
  const tab = (key: 'games' | 'stats', href: string, label: string) => (
    <Link
      href={href}
      aria-current={current === key ? 'page' : undefined}
      className={`min-h-11 flex items-center justify-center rounded-lg text-sm font-bold transition-colors ${
        current === key ? 'bg-[var(--surface)] text-[var(--green)] shadow-sm' : 'text-[var(--ink-sub)]'
      }`}
    >
      {label}
    </Link>
  )
  return (
    <div className="space-y-4">
      <Breadcrumbs items={crumbs} />
      <Link href={paths.team} className="flex items-center gap-2 min-w-0 w-fit group">
        <TeamAvatar name={team.name} logoUrl={team.logo_url} size={28} />
        <span className="text-sm font-bold text-[var(--ink-sub)] group-hover:text-[var(--green)] truncate">{team.name}</span>
      </Link>
      <h1 className="text-xl font-black text-[var(--ink)] break-words">{title}</h1>
      <nav className="grid grid-cols-2 gap-1 bg-[var(--bg)] border border-[var(--line)] rounded-xl p-1" aria-label="チームの記録">
        {tab('games', paths.games, '試合結果')}
        {tab('stats', paths.stats, '成績')}
      </nav>
    </div>
  )
}
