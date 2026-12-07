import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import { comparePlayers } from '@/lib/players'
import type { Player } from '@/lib/types'
import GuestGameImporter from '@/components/GuestGameImporter'
import TeamSwitcher from '@/components/TeamSwitcher'

export const metadata = pageMetadata({ title: 'ゲストの試合を取り込む', path: '/mypage/games/import', noindex: true })

// この端末でゲストとして記録した試合を、選択中のチームに取り込む
export default async function ImportGuestGamesPage() {
  const { supabase, teams, selectedTeam: team } = await requireMyTeams()
  if (!team) redirect('/mypage/team/new')

  const { data } = await supabase.from('players').select('*').eq('team_id', team.id)
  const players = ((data ?? []) as Player[]).sort(comparePlayers)

  return (
    <div className="max-w-md mx-auto px-4 py-8 space-y-5">
      <div>
        <Link href="/mypage/games" className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← 試合一覧に戻る
        </Link>
        <h1 className="text-xl font-black text-[var(--ink)] mt-3">ゲストの試合を取り込む</h1>
        <p className="text-sm text-[var(--ink-sub)] mt-1 break-words">
          取り込み先：<span className="font-bold text-[var(--ink)]">{team.name}</span>
        </p>
      </div>

      <TeamSwitcher teams={teams} selectedId={team.id} />

      <GuestGameImporter
        key={team.id}
        team={{ id: team.id, name: team.name, statsPublic: !!team.stats_public }}
        players={players}
      />
    </div>
  )
}
