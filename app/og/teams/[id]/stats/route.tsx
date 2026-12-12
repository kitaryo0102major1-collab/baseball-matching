import { seasonLabel } from '@/lib/games'
import { comparePlayers } from '@/lib/players'
import { getPublicPlayers, getPublicStatsGames, getPublicTeam, statsSettings } from '@/lib/publicTeam'
import { computeRankings, computeStats, filterGames, formatEra, formatRate, qualification, type RankingKey } from '@/lib/stats'
import { teamStatsImage } from '@/lib/og/teamImages'

// 画像に出すランキング1位の部門（チームページの「成績」欄と同じ）
const LEADERS: { key: RankingKey; format: (v: number) => string }[] = [
  { key: 'avg', format: formatRate },
  { key: 'hr', format: (v) => `${v}本` },
  { key: 'era', format: formatEra },
]

// 成績を公開しているチームの成績ページの OGP 画像（今年度の勝敗・勝率とランキング1位）。非公開のチームは 404（キャッシュしない）
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) return new Response('Not Found', { status: 404 })

  const [games, players] = await Promise.all([getPublicStatsGames(team.id), getPublicPlayers(team.id)])
  const s = statsSettings(team)
  const season = filterGames(games, { season: s.currentSeason, seasonStartMonth: s.startMonth, gameType: null, tournament: null })
  const stats = computeStats(season, s.inningsPerGame)
  // 選手名は表示名だけ。助っ人はランキングから除く
  const playerById = new Map(players.map((p) => [p.id, p]))
  const rankings = computeRankings(stats, qualification(season.length, s.qualifyPaRate, s.qualifyIpRate), {
    exclude: new Set(players.filter((p) => p.is_helper).map((p) => p.id)),
    tieOrder: (a, b) => {
      const pa = playerById.get(a)
      const pb = playerById.get(b)
      return pa && pb ? comparePlayers(pa, pb) : pa ? -1 : pb ? 1 : 0
    },
  })

  return teamStatsImage(team, {
    seasonLabel: seasonLabel(s.currentSeason, s.startMonth),
    games: season.length,
    w: stats.team.w,
    l: stats.team.l,
    d: stats.team.d,
    pct: formatRate(stats.team.pct),
    leaders: LEADERS.map(({ key, format }) => {
      const c = rankings.find((r) => r.key === key)!
      const first = c.entries.filter((e) => e.rank === 1)
      return {
        title: c.title,
        names: first.map((e) => playerById.get(e.playerId)?.display_name).filter((n): n is string => !!n),
        value: first.length ? format(first[0].value) : '',
      }
    }),
  })
}
