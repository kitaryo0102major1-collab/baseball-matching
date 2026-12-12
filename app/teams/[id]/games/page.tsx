import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { seasonLabel, seasonYear } from '@/lib/games'
import { gameSummary, getPublicStatsGames, getPublicTeam, publicOgPaths, publicTeamPaths, statsSettings } from '@/lib/publicTeam'
import { breadcrumbLd, publicTeamCrumbs } from '@/lib/publicTeamJsonLd'
import { pageMetadata } from '@/lib/seo'
import type { StatsGame } from '@/lib/stats'
import type { TeamProfile } from '@/lib/types'
import JsonLd from '@/components/JsonLd'
import PublicGameRow from '@/components/PublicGameRow'
import PublicTeamHeader from '@/components/PublicTeamHeader'
import ScoresPromo from '@/components/PublicScoresPromo'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

// 表示する年度。?year= がなければ今年度、試合のない年度でも今年度は出す
function pickSeason(team: TeamProfile, games: StatsGame[], yearParam: string | string[] | undefined) {
  const { startMonth, currentSeason } = statsSettings(team)
  const seasons = [...new Set([currentSeason, ...games.map((g) => seasonYear(g.game.game_date, startMonth))])].sort((a, b) => b - a)
  const requested = Number(typeof yearParam === 'string' ? yearParam : NaN)
  const season = seasons.includes(requested) ? requested : currentSeason
  return { seasons, season, currentSeason, startMonth, isDefault: season === currentSeason }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) return { title: 'ページが見つかりません', robots: { index: false } }
  const games = await getPublicStatsGames(team.id)
  const { year } = await searchParams
  const { season, startMonth, isDefault } = pickSeason(team, games, year)
  const label = seasonLabel(season, startMonth)
  const shown = games.filter((g) => seasonYear(g.game.game_date, startMonth) === season).map(gameSummary)
  const record = { 勝: 0, 敗: 0, 分: 0 }
  for (const g of shown) record[g.result]++
  const area = [team.prefecture, team.city].filter(Boolean).join(' ')
  const summary = shown.length ? `${shown.length}試合 ${record.勝}勝${record.敗}敗${record.分}分。` : ''
  const paths = publicTeamPaths(team.id)
  return pageMetadata({
    title: `${team.name}の試合結果（${label}）`,
    description: `${area}の草野球チーム「${team.name}」の${label}の試合結果です。${summary}日付・対戦相手・スコア・勝敗と、各試合のスコアボード・打撃成績・投手成績を見られます。`,
    path: isDefault ? paths.games : `${paths.games}?year=${season}`,
    image: publicOgPaths(team.id).team(team.updated_at),
  })
}

// 成績を公開しているチームの試合一覧（年度ごと、確定した試合だけ）
export default async function PublicTeamGamesPage({ params, searchParams }: Props) {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) notFound()

  const allGames = await getPublicStatsGames(team.id)
  const { year } = await searchParams
  const { seasons, season, currentSeason, startMonth } = pickSeason(team, allGames, year)
  const paths = publicTeamPaths(team.id)
  const games = allGames
    .filter((g) => seasonYear(g.game.game_date, startMonth) === season)
    .map(gameSummary)
    .reverse()
  const record = { 勝: 0, 敗: 0, 分: 0 }
  for (const g of games) record[g.result]++
  const crumbs = publicTeamCrumbs(team, [{ name: '試合結果' }])

  return (
    <div className="max-w-md mx-auto px-4 py-8 space-y-5">
      <JsonLd data={breadcrumbLd(crumbs, paths.games)} />
      <PublicTeamHeader team={team} current="games" title="試合結果" crumbs={crumbs} />

      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="年度">
          {seasons.map((y) => {
            const active = y === season
            return (
              <Link
                key={y}
                href={y === currentSeason ? paths.games : `${paths.games}?year=${y}`}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 text-[13px] px-3 py-1.5 rounded-full border transition-colors ${
                  active
                    ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]'
                    : 'bg-[var(--surface)] text-[var(--ink-sub)] border-[var(--line)]'
                }`}
              >
                {seasonLabel(y, startMonth)}
              </Link>
            )
          })}
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-bold text-[var(--ink)]">
              {seasonLabel(season, startMonth)}の試合（{games.length}）
            </h2>
            {games.length > 0 && (
              <p className="text-xs text-[var(--ink-sub)] shrink-0">
                {record.勝}勝 {record.敗}敗 {record.分}分
              </p>
            )}
          </div>
          {startMonth !== 1 && <p className="text-xs text-[var(--ink-mute)] mt-1">年度は{startMonth}月始まりです。</p>}
        </div>

        {games.length === 0 ? (
          <p className="text-sm text-[var(--ink-mute)] text-center py-6">この年度の確定した試合はまだありません。</p>
        ) : (
          <ul className="divide-y divide-[var(--line)] -mx-1">
            {games.map((g) => (
              <li key={g.id}>
                <PublicGameRow game={g} href={paths.game(g.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <ScoresPromo />
    </div>
  )
}

