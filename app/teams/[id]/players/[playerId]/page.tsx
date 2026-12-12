import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { handednessLabel, positionLabel } from '@/lib/players'
import { getPublicPlayers, getPublicStatsGames, getPublicTeam, isUuid, publicOgPaths, publicTeamPaths, statsSettings } from '@/lib/publicTeam'
import { breadcrumbLd, publicTeamCrumbs } from '@/lib/publicTeamJsonLd'
import { pageMetadata } from '@/lib/seo'
import JsonLd from '@/components/JsonLd'
import PlayerStatsView from '@/components/PlayerStatsView'
import PublicTeamHeader from '@/components/PublicTeamHeader'
import ScoresPromo from '@/components/PublicScoresPromo'

interface Props {
  params: Promise<{ id: string; playerId: string }>
}

// 公開チームの選手だけ（ほかのチームの選手・存在しない選手は null → 404）。本名は player_profiles にないので読まない
const getPublicPlayer = cache(async (teamId: string, playerId: string) => {
  if (!isUuid(playerId)) return null
  const team = await getPublicTeam(teamId)
  if (!team) return null
  const player = (await getPublicPlayers(team.id)).find((p) => p.id === playerId)
  return player ? { team, player } : null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, playerId } = await params
  const found = await getPublicPlayer(id, playerId)
  if (!found) return { title: 'ページが見つかりません', robots: { index: false } }
  const { team, player } = found
  const number = player.number ? `（背番号${player.number}）` : ''
  return pageMetadata({
    title: `${player.display_name}の成績（${team.name}）`,
    description: `草野球チーム「${team.name}」の${player.display_name}${number}の成績です。打率・OPS などの打撃成績、防御率などの投手成績、年度別の成績、試合ごとの記録、打球方向の分布を見られます。`,
    path: publicTeamPaths(team.id).player(player.id),
    image: publicOgPaths(team.id).team(team.updated_at),
  })
}

// 成績を公開しているチームの選手の個人ページ（閲覧だけ）
export default async function PublicPlayerPage({ params }: Props) {
  const { id, playerId } = await params
  const found = await getPublicPlayer(id, playerId)
  if (!found) notFound()
  const { team, player } = found
  const paths = publicTeamPaths(team.id)

  // この選手が出場した試合だけ渡す
  const games = (await getPublicStatsGames(team.id)).filter((g) => g.lineups.some((r) => r.player_id === player.id))
  const s = statsSettings(team)
  const hand = handednessLabel(player)
  const positions = player.positions.map(positionLabel).join('・')
  const crumbs = publicTeamCrumbs(team, [{ name: '成績', path: paths.stats }, { name: player.display_name }])

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <JsonLd data={breadcrumbLd(crumbs, paths.player(player.id))} />
      <PublicTeamHeader team={team} current={null} title="選手の成績" crumbs={crumbs} />

      <div className="flex items-center gap-3">
        <span className="w-14 h-14 shrink-0 rounded-full border-2 border-[var(--green)] flex items-center justify-center text-lg font-black text-[var(--green)] tabular-nums">
          {player.number ?? '–'}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-xl font-black text-[var(--ink)] break-words">{player.display_name}</h2>
            {player.is_helper && (
              <span className="shrink-0 text-[11px] font-bold text-[#9A6B00] bg-[#FFF4D6] border border-[#F0DDA0] rounded-full px-2 py-0.5">助っ人</span>
            )}
            {!player.active && (
              <span className="shrink-0 text-[11px] font-bold text-[var(--ink-mute)] bg-[var(--bg)] border border-[var(--line)] rounded-full px-2 py-0.5">退団</span>
            )}
          </div>
          {(hand || positions) && <p className="text-sm text-[var(--ink-sub)] mt-0.5">{[hand, positions].filter(Boolean).join(' ／ ')}</p>}
        </div>
      </div>

      <PlayerStatsView
        playerId={player.id}
        games={games}
        seasonStartMonth={s.startMonth}
        currentSeason={s.currentSeason}
        inningsPerGame={s.inningsPerGame}
        gameHrefBase={paths.games}
      />

      <div className="text-center">
        <Link href={paths.stats} className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← チームの成績へ
        </Link>
      </div>

      <ScoresPromo />
    </div>
  )
}
