'use client'

import Link from 'next/link'
import { formatEra, formatQualify, formatRate, type Qualification, type RankingCategory, type RankingKey } from '@/lib/stats'
import type { PlayerProfile } from '@/lib/types'

// 値の表示（率は「.333」、防御率・WHIP は「2.57」、数は単位付き）
const FORMAT: Record<RankingKey, (v: number) => string> = {
  avg: formatRate,
  obp: formatRate,
  ops: formatRate,
  era: formatEra,
  whip: formatEra,
  hr: (v) => `${v}本`,
  rbi: (v) => `${v}打点`,
  h: (v) => `${v}安打`,
  sb: (v) => `${v}盗塁`,
  w: (v) => `${v}勝`,
  so: (v) => `${v}奪三振`,
  sv: (v) => `${v}S`,
}

// 選手の個人ページ（docs/score-spec.md「3. 画面」）。公開ページは /teams/[id]/players
export const MY_PLAYER_STATS_BASE = '/mypage/stats/players'

// 成績の「ランキング」タブ。部門ごとに上位3位まで（1位は大きく）
export default function TeamStatsRanking({
  rankings,
  playerById,
  q,
  playerHrefBase = MY_PLAYER_STATS_BASE,
}: {
  rankings: RankingCategory[]
  playerById: Map<string, PlayerProfile>
  q: Qualification
  // 選手名のリンク先（{playerHrefBase}/{選手のid}）
  playerHrefBase?: string
}) {
  const groups: [RankingCategory['group'], string][] = [
    ['batting', '打撃'],
    ['pitching', '投手'],
  ]
  return (
    <div className="space-y-5">
      {groups.map(([group, heading]) => (
        <section key={group} className="space-y-3">
          <h2 className="text-base font-black text-[var(--ink)]">{heading}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {rankings
              .filter((c) => c.group === group)
              .map((c) => (
                <RankingCard key={c.key} category={c} playerById={playerById} q={q} playerHrefBase={playerHrefBase} />
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function RankingCard({
  category: c,
  playerById,
  q,
  playerHrefBase,
}: {
  category: RankingCategory
  playerById: Map<string, PlayerProfile>
  q: Qualification
  playerHrefBase: string
}) {
  const format = FORMAT[c.key]
  const first = c.entries.filter((e) => e.rank === 1)
  const rest = c.entries.filter((e) => e.rank > 1)
  const qualifyNote = c.group === 'batting' ? `規定打席 ${formatQualify(q.pa)}` : `規定投球回 ${formatQualify(q.ip)}`

  return (
    <article className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--ink)]">{c.title}</h3>
        {c.rate && <span className="text-[11px] text-[var(--ink-mute)]">{qualifyNote}以上</span>}
      </div>

      {c.entries.length === 0 ? (
        <p className="text-sm text-[var(--ink-mute)] py-2">
          {c.noQualified ? `規定に達した選手がいません（${qualifyNote}）` : '記録した選手がいません'}
        </p>
      ) : (
        <>
          <ol className="space-y-1">
            {first.map((e) => (
              <li key={e.playerId} className="flex items-center gap-3 bg-[var(--bg)] rounded-xl px-3 py-2.5">
                <span className="shrink-0 w-7 h-7 rounded-full bg-[var(--green)] text-white text-sm font-black flex items-center justify-center" aria-label="1位">
                  1
                </span>
                <PlayerName player={playerById.get(e.playerId)} href={`${playerHrefBase}/${e.playerId}`} className="text-lg font-black" />
                <span className="ml-auto shrink-0 text-2xl font-black text-[var(--green)] tabular-nums">{format(e.value)}</span>
              </li>
            ))}
          </ol>
          {rest.length > 0 && (
            <ol className="divide-y divide-[var(--line)]">
              {rest.map((e) => (
                <li key={e.playerId} className="flex items-center gap-3 px-3 py-2">
                  <span className="shrink-0 w-7 text-center text-sm font-bold text-[var(--ink-mute)] tabular-nums">{e.rank}位</span>
                  <PlayerName player={playerById.get(e.playerId)} href={`${playerHrefBase}/${e.playerId}`} className="text-sm font-bold" />
                  <span className="ml-auto shrink-0 text-sm font-bold text-[var(--ink-sub)] tabular-nums">{format(e.value)}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </article>
  )
}

function PlayerName({ player, href, className }: { player: PlayerProfile | undefined; href: string; className: string }) {
  if (!player) return <span className={`${className} text-[var(--ink-mute)] truncate`}>（名簿にない選手）</span>
  return (
    <Link
      href={href}
      className={`${className} min-w-0 flex items-center gap-1.5 min-h-11 text-[var(--ink)] hover:text-[var(--green)] hover:underline`}
    >
      {player.number && <span className="shrink-0 text-xs font-normal text-[var(--ink-mute)] tabular-nums">{player.number}</span>}
      <span className="truncate">{player.display_name}</span>
    </Link>
  )
}
