import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import { DEFAULT_INNINGS, seasonYear } from '@/lib/games'
import { todayJST } from '@/lib/dates'
import { handednessLabel, positionLabel } from '@/lib/players'
import { loadTeamStatsGames } from '@/lib/teamStatsData'
import type { Player } from '@/lib/types'
import PlayerStatsView from '@/components/PlayerStatsView'

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  return pageMetadata({ title: '選手の成績', path: `/mypage/stats/players/${id}`, noindex: true })
}

// 選手の個人ページ（成績・年度別・試合ごとの記録・打球方向の分布図）。選択中のチームの選手だけ
export default async function PlayerStatsPage({ params }: Props) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()

  const { supabase, selectedTeam: team } = await requireMyTeams()
  if (!team) redirect('/mypage/team/new')

  const { data } = await supabase.from('players').select('*').eq('id', id).eq('team_id', team.id).maybeSingle()
  const player = data as Player | null
  if (!player) notFound()

  // この選手が出場した試合だけ渡す（ほかの試合はこの選手の成績に影響しない）
  const games = (await loadTeamStatsGames(supabase, team.id)).filter((g) => g.lineups.some((r) => r.player_id === player.id))
  const startMonth = team.season_start_month ?? 1
  const hand = handednessLabel(player)
  const positions = player.positions.map(positionLabel).join('・')

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <div>
        <Link href="/mypage/stats" className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← 成績に戻る
        </Link>
        <div className="flex items-center gap-3 mt-3">
          <span className="w-14 h-14 shrink-0 rounded-full border-2 border-[var(--green)] flex items-center justify-center text-lg font-black text-[var(--green)] tabular-nums">
            {player.number ?? '–'}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="text-xl font-black text-[var(--ink)] break-words">{player.display_name}</h1>
              {player.is_helper && (
                <span className="shrink-0 text-[11px] font-bold text-[#9A6B00] bg-[#FFF4D6] border border-[#F0DDA0] rounded-full px-2 py-0.5">助っ人</span>
              )}
              {!player.active && (
                <span className="shrink-0 text-[11px] font-bold text-[var(--ink-mute)] bg-[var(--bg)] border border-[var(--line)] rounded-full px-2 py-0.5">退団</span>
              )}
            </div>
            <p className="text-sm text-[var(--ink-sub)] mt-0.5">
              {[hand, positions].filter(Boolean).join(' ／ ') || '投打・守備位置は未設定'}
            </p>
            {player.real_name && player.real_name !== player.display_name && (
              <p className="text-[11px] text-[var(--ink-mute)] mt-0.5">本名 {player.real_name}（管理者だけに表示）</p>
            )}
          </div>
        </div>
        <p className="text-xs text-[var(--ink-mute)] mt-2 break-words">{team.name}</p>
      </div>

      <PlayerStatsView
        key={`${team.id}:${startMonth}`}
        playerId={player.id}
        games={games}
        seasonStartMonth={startMonth}
        currentSeason={seasonYear(todayJST(), startMonth)}
        inningsPerGame={team.innings_per_game ?? DEFAULT_INNINGS}
      />
    </div>
  )
}
