import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import { DEFAULT_INNINGS, DEFAULT_QUALIFY_IP_RATE, DEFAULT_QUALIFY_PA_RATE, seasonYear } from '@/lib/games'
import { todayJST } from '@/lib/dates'
import { loadTeamStatsGames } from '@/lib/teamStatsData'
import type { Player } from '@/lib/types'
import TeamSwitcher from '@/components/TeamSwitcher'
import TeamStatsView from '@/components/TeamStatsView'

export const metadata = pageMetadata({ title: '成績', path: '/mypage/stats', noindex: true })

// チームの基本成績（打撃・投手・チーム）。確定した試合だけを集計する
export default async function TeamStatsPage() {
  const { supabase, teams, selectedTeam: team } = await requireMyTeams()
  if (!team) redirect('/mypage/team/new')

  const [statsGames, { data: players }] = await Promise.all([
    loadTeamStatsGames(supabase, team.id),
    // 退団した選手も、その年度に出場していれば表に出す
    supabase.from('players').select('*').eq('team_id', team.id),
  ])

  const startMonth = team.season_start_month ?? 1

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <div>
        <Link href="/mypage" className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← マイページに戻る
        </Link>
        <h1 className="text-xl font-black text-[var(--ink)] mt-3">成績</h1>
        <p className="text-sm text-[var(--ink-sub)] mt-1 break-words">{team.name}</p>
      </div>

      <TeamSwitcher teams={teams} selectedId={team.id} />

      {/* チームを切り替えたら絞り込みも初めから（年度の開始月を変えたときも、年度の選択を作り直す） */}
      <TeamStatsView
        key={`${team.id}:${startMonth}`}
        games={statsGames}
        players={(players ?? []) as Player[]}
        seasonStartMonth={startMonth}
        currentSeason={seasonYear(todayJST(), startMonth)}
        inningsPerGame={team.innings_per_game ?? DEFAULT_INNINGS}
        qualifyPaRate={Number(team.qualify_pa_rate ?? DEFAULT_QUALIFY_PA_RATE)}
        qualifyIpRate={Number(team.qualify_ip_rate ?? DEFAULT_QUALIFY_IP_RATE)}
      />

      <p className="text-xs text-[var(--ink-mute)] text-center">
        換算のイニング数・規定の倍率・年度の開始月は
        <Link href="/mypage/team#stats-settings" className="text-[var(--green)] underline">
          チーム設定の「成績の設定」
        </Link>
        で変えられます。
      </p>
    </div>
  )
}
