import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { todayJST } from '@/lib/dates'
import { getPublicPlayers, getPublicStatsGames, getPublicTeam, publicOgPaths, publicTeamPaths, statsSettings } from '@/lib/publicTeam'
import { breadcrumbLd, publicTeamCrumbs } from '@/lib/publicTeamJsonLd'
import { pageMetadata } from '@/lib/seo'
import JsonLd from '@/components/JsonLd'
import PublicTeamHeader from '@/components/PublicTeamHeader'
import ScoresPromo from '@/components/PublicScoresPromo'
import TeamStatsView from '@/components/TeamStatsView'

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) return { title: 'ページが見つかりません', robots: { index: false } }
  const area = [team.prefecture, team.city].filter(Boolean).join(' ')
  return pageMetadata({
    title: `${team.name}の成績（打撃・投手・ランキング）`,
    description: `${area}の草野球チーム「${team.name}」の成績です。打率・本塁打・打点・OPS などの打撃成績、防御率・奪三振・WHIP などの投手成績、チームの勝敗とランキングを年度・試合の種類ごとに見られます。`,
    path: publicTeamPaths(team.id).stats,
    // 成績は試合を確定するたびに変わるので、日ごとに別の URL にする
    image: publicOgPaths(team.id).stats(todayJST()),
  })
}

// 成績を公開しているチームの成績（打撃・投手・チーム・ランキング）。閲覧だけ
export default async function PublicTeamStatsPage({ params }: Props) {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) notFound()

  const [games, players] = await Promise.all([getPublicStatsGames(team.id), getPublicPlayers(team.id)])
  const s = statsSettings(team)
  const crumbs = publicTeamCrumbs(team, [{ name: '成績' }])

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <JsonLd data={breadcrumbLd(crumbs, publicTeamPaths(team.id).stats)} />
      <PublicTeamHeader team={team} current="stats" title="成績" crumbs={crumbs} />

      <TeamStatsView
        games={games}
        players={players}
        seasonStartMonth={s.startMonth}
        currentSeason={s.currentSeason}
        inningsPerGame={s.inningsPerGame}
        qualifyPaRate={s.qualifyPaRate}
        qualifyIpRate={s.qualifyIpRate}
        playerHrefBase={publicTeamPaths(team.id).playersBase}
        publicView
      />

      <ScoresPromo />
    </div>
  )
}
