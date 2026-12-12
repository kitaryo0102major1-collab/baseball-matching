import Link from 'next/link'
import { seasonLabel } from '@/lib/games'
import { comparePlayers } from '@/lib/players'
import { gameSummary, getPublicPlayers, getPublicStatsGames, publicTeamPaths, statsSettings } from '@/lib/publicTeam'
import { computeRankings, computeStats, filterGames, formatEra, formatRate, qualification, type RankingKey } from '@/lib/stats'
import type { TeamProfile } from '@/lib/types'
import PublicGameRow from './PublicGameRow'

// チームページに出すランキングの部門
const SUMMARY_RANKINGS: { key: RankingKey; format: (v: number) => string }[] = [
  { key: 'avg', format: formatRate },
  { key: 'hr', format: (v) => `${v}本` },
  { key: 'era', format: formatEra },
]

// 成績を公開しているチームのチームページ（/teams/[id]）の「成績」欄。今年度の勝敗・勝率、最近の試合、ランキングの上位と、公開ページへのリンク。
// 呼び出し側で stats_public のチームだけ出す（ここでも読めなければ何も出さない）
export default async function TeamStatsSummary({ team }: { team: TeamProfile }) {
  const [games, players] = await Promise.all([getPublicStatsGames(team.id), getPublicPlayers(team.id)])
  const s = statsSettings(team)
  const paths = publicTeamPaths(team.id)

  const season = filterGames(games, { season: s.currentSeason, seasonStartMonth: s.startMonth, gameType: null, tournament: null })
  const stats = computeStats(season, s.inningsPerGame)
  const playerById = new Map(players.map((p) => [p.id, p]))
  const helperIds = new Set(players.filter((p) => p.is_helper).map((p) => p.id))
  const rankings = computeRankings(stats, qualification(season.length, s.qualifyPaRate, s.qualifyIpRate), {
    exclude: helperIds,
    tieOrder: (a, b) => {
      const pa = playerById.get(a)
      const pb = playerById.get(b)
      return pa && pb ? comparePlayers(pa, pb) : pa ? -1 : pb ? 1 : 0
    },
  })
  const recent = games.slice(-3).reverse().map(gameSummary)
  const label = seasonLabel(s.currentSeason, s.startMonth)

  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 space-y-5" aria-labelledby="team-stats-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="team-stats-heading" className="text-base font-bold text-[var(--ink)]">
          成績
        </h2>
        <span className="text-xs text-[var(--ink-mute)]">{label}</span>
      </div>

      {season.length === 0 ? (
        <p className="text-sm text-[var(--ink-mute)]">{label}の確定した試合はまだありません。</p>
      ) : (
        <dl className="grid grid-cols-4 gap-2">
          {(
            [
              ['勝', String(stats.team.w)],
              ['敗', String(stats.team.l)],
              ['分', String(stats.team.d)],
              ['勝率', formatRate(stats.team.pct)],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div key={k} className="bg-[var(--bg)] rounded-xl py-3 text-center">
              <dt className="text-xs text-[var(--ink-mute)]">{k}</dt>
              <dd className="text-lg font-black text-[var(--ink)] tabular-nums mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {recent.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">最近の試合</h3>
          <ul className="divide-y divide-[var(--line)] -mx-1 mt-1">
            {recent.map((g) => (
              <li key={g.id}>
                <PublicGameRow game={g} href={paths.game(g.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {season.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">ランキング（{label}）</h3>
          <ul className="mt-2 space-y-1.5">
            {SUMMARY_RANKINGS.map(({ key, format }) => {
              const c = rankings.find((r) => r.key === key)
              if (!c) return null
              const first = c.entries.filter((e) => e.rank === 1)
              return (
                <li key={key} className="flex items-center gap-3 bg-[var(--bg)] rounded-xl px-3 py-2.5">
                  <span className="shrink-0 w-24 text-xs font-bold text-[var(--ink-sub)]">{c.title}</span>
                  {first.length === 0 ? (
                    <span className="text-sm text-[var(--ink-mute)]">{c.noQualified ? '規定に達した選手なし' : '該当なし'}</span>
                  ) : (
                    <>
                      <span className="min-w-0 flex flex-wrap gap-x-2 text-sm font-bold">
                        {first.map((e) => {
                          const p = playerById.get(e.playerId)
                          return p ? (
                            <Link key={e.playerId} href={paths.player(p.id)} className="text-[var(--ink)] hover:text-[var(--green)] hover:underline">
                              {p.display_name}
                            </Link>
                          ) : null
                        })}
                      </span>
                      <span className="ml-auto shrink-0 text-base font-black text-[var(--green)] tabular-nums">{format(first[0].value)}</span>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={paths.games}
          className="text-center bg-[var(--surface)] border border-[var(--green)]/40 text-[var(--green)] font-bold py-3 rounded-xl text-sm hover:bg-[var(--green-bg)] transition-colors"
        >
          試合結果を見る
        </Link>
        <Link
          href={paths.stats}
          className="text-center bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          成績を見る
        </Link>
      </div>
    </section>
  )
}
