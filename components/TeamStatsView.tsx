'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { seasonLabel } from '@/lib/games'
import { comparePlayers } from '@/lib/players'
import { inningsLabel } from '@/lib/scoring/pitching'
import {
  computeStats,
  filterGames,
  formatEra,
  formatRate,
  seasonsOf,
  tournamentsOf,
  type BattingStats,
  type PitchingStats,
  type StatsGame,
} from '@/lib/stats'
import type { GameType, Player } from '@/lib/types'

interface Props {
  games: StatsGame[]
  players: Player[]
  seasonStartMonth: number
  currentSeason: number
  inningsPerGame: number
}

type Tab = 'batting' | 'pitching' | 'team'
// 'all' は通算
type Season = number | 'all'
type Kind = { type: 'all' } | { type: 'game'; gameType: GameType } | { type: 'tournament'; name: string }

interface Column<T> {
  key: string
  label: string
  value: (row: T) => number | null
  show: (row: T) => string
  // 小さいほど良い（防御率）は昇順から
  ascending?: boolean
}

const BATTING_COLUMNS: Column<BattingStats>[] = [
  { key: 'avg', label: '打率', value: (b) => b.avg, show: (b) => formatRate(b.avg) },
  ...(
    [
      ['g', '試合'],
      ['pa', '打席'],
      ['ab', '打数'],
      ['h', '安打'],
      ['doubles', '二塁打'],
      ['triples', '三塁打'],
      ['hr', '本塁打'],
      ['tb', '塁打'],
      ['rbi', '打点'],
      ['r', '得点'],
      ['so', '三振'],
      ['bb', '四球'],
      ['hbp', '死球'],
      ['sh', '犠打'],
      ['sf', '犠飛'],
      ['sb', '盗塁'],
      ['cs', '盗塁死'],
      ['gidp', '併殺打'],
      ['e', '失策'],
    ] as [keyof BattingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (b: BattingStats) => b[k] as number, show: (b: BattingStats) => String(b[k]) })),
]

const PITCHING_COLUMNS: Column<PitchingStats>[] = [
  { key: 'era', label: '防御率', value: (p) => p.era, show: (p) => formatEra(p.era), ascending: true },
  ...(
    [
      ['g', '登板'],
      ['gs', '先発'],
      ['w', '勝'],
      ['l', '敗'],
      ['sv', 'S'],
      ['hld', 'H'],
    ] as [keyof PitchingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (p: PitchingStats) => p[k] as number, show: (p: PitchingStats) => String(p[k]) })),
  { key: 'outs', label: '投球回', value: (p) => p.outs, show: (p) => inningsLabel(p.outs) },
  ...(
    [
      ['bf', '打者'],
      ['h', '被安打'],
      ['hr', '被本塁打'],
      ['r', '失点'],
      ['er', '自責点'],
      ['so', '奪三振'],
      ['bb', '与四球'],
      ['hbp', '与死球'],
    ] as [keyof PitchingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (p: PitchingStats) => p[k] as number, show: (p: PitchingStats) => String(p[k]) })),
]

const CHIP = 'shrink-0 text-[13px] px-3 min-h-9 rounded-full border transition-colors'
const chipClass = (active: boolean) =>
  `${CHIP} ${active ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]' : 'bg-[var(--surface)] text-[var(--ink-sub)] border-[var(--line)]'}`

export default function TeamStatsView({ games, players, seasonStartMonth, currentSeason, inningsPerGame }: Props) {
  const seasons = useMemo(() => seasonsOf(games, seasonStartMonth), [games, seasonStartMonth])
  const [season, setSeason] = useState<Season>(seasons.includes(currentSeason) ? currentSeason : (seasons[0] ?? 'all'))
  const [kind, setKind] = useState<Kind>({ type: 'all' })
  const [tab, setTab] = useState<Tab>('batting')
  const [withHelpers, setWithHelpers] = useState(false)

  const seasonFilter = { season: season === 'all' ? null : season, seasonStartMonth }
  const tournaments = tournamentsOf(games, seasonFilter)

  // 年度を変えて、その年度にない大会を選んでいたら全試合に戻す（あとで通算に戻しても大会のままにしない）
  function selectSeason(next: Season) {
    setSeason(next)
    if (kind.type === 'tournament' && !tournamentsOf(games, { season: next === 'all' ? null : next, seasonStartMonth }).includes(kind.name)) {
      setKind({ type: 'all' })
    }
  }

  const filtered = filterGames(games, {
    ...seasonFilter,
    gameType: kind.type === 'game' ? kind.gameType : null,
    tournament: kind.type === 'tournament' ? kind.name : null,
  })
  const stats = computeStats(filtered, inningsPerGame)
  const playerById = new Map(players.map((p) => [p.id, p]))
  const helperIds = new Set(players.filter((p) => p.is_helper).map((p) => p.id))
  const hasHelpers = [...stats.batting, ...stats.pitching].some((s) => helperIds.has(s.playerId))
  const visible = <T extends { playerId: string }>(rows: T[]) => rows.filter((r) => withHelpers || !helperIds.has(r.playerId))

  if (seasons.length === 0) {
    return (
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 text-center space-y-4">
        <p className="text-sm text-[var(--ink-sub)]">試合を確定すると成績が出ます</p>
        <Link
          href="/mypage/games"
          className="block bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          試合一覧へ
        </Link>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="年度">
          {seasons.map((y) => (
            <button key={y} type="button" aria-pressed={season === y} onClick={() => selectSeason(y)} className={chipClass(season === y)}>
              {seasonLabel(y, seasonStartMonth)}
            </button>
          ))}
          <button type="button" aria-pressed={season === 'all'} onClick={() => selectSeason('all')} className={chipClass(season === 'all')}>
            通算
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="試合の種類">
          {(
            [
              [{ type: 'all' }, '全試合'],
              [{ type: 'game', gameType: '練習試合' }, '練習試合'],
              [{ type: 'game', gameType: '公式戦' }, '公式戦'],
              ...tournaments.map((name) => [{ type: 'tournament', name }, name] as [Kind, string]),
            ] as [Kind, string][]
          ).map(([k, label]) => {
            const active = JSON.stringify(k) === JSON.stringify(kind)
            return (
              <button key={JSON.stringify(k)} type="button" aria-pressed={active} onClick={() => setKind(k)} className={`${chipClass(active)} max-w-[12rem] truncate`}>
                {label}
              </button>
            )
          })}
        </div>
        {seasonStartMonth !== 1 && season !== 'all' && (
          <p className="text-xs text-[var(--ink-mute)]">年度は{seasonStartMonth}月始まりです（チーム設定）。</p>
        )}
      </section>

      <div className="grid grid-cols-3 gap-1 bg-[var(--bg)] border border-[var(--line)] rounded-xl p-1" role="tablist">
        {(
          [
            ['batting', '打撃'],
            ['pitching', '投手'],
            ['team', 'チーム'],
          ] as [Tab, string][]
        ).map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 rounded-lg text-sm font-bold transition-colors ${
              tab === t ? 'bg-[var(--surface)] text-[var(--green)] shadow-sm' : 'text-[var(--ink-sub)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-[var(--ink-mute)] text-center py-8 bg-[var(--surface)] border border-[var(--line)] rounded-2xl">
          この条件の確定した試合はありません。
        </p>
      ) : tab === 'team' ? (
        <TeamTable team={stats.team} />
      ) : (
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
          {hasHelpers && (
            <label className="flex items-center gap-2 text-sm text-[var(--ink-sub)] min-h-11 cursor-pointer w-fit">
              <input type="checkbox" checked={withHelpers} onChange={(e) => setWithHelpers(e.target.checked)} className="w-4 h-4 accent-[var(--green)]" />
              助っ人も含める
            </label>
          )}
          {tab === 'batting' ? (
            <SortableTable key="batting" rows={visible(stats.batting)} columns={BATTING_COLUMNS} playerById={playerById} empty="打席の記録はありません。" />
          ) : (
            <>
              <SortableTable key="pitching" rows={visible(stats.pitching)} columns={PITCHING_COLUMNS} playerById={playerById} empty="投手の記録はありません。" />
              <p className="text-xs text-[var(--ink-mute)]">防御率は{inningsPerGame}回で換算しています（チーム設定のイニング数）。</p>
            </>
          )}
          <p className="text-xs text-[var(--ink-mute)]">確定した{filtered.length}試合の成績です。列名を押すと並び替えます。</p>
        </section>
      )}
    </div>
  )
}

function TeamTable({ team }: { team: ReturnType<typeof computeStats>['team'] }) {
  const items: [string, string][] = [
    ['試合', String(team.g)],
    ['勝', String(team.w)],
    ['敗', String(team.l)],
    ['分', String(team.d)],
    ['勝率', formatRate(team.pct)],
    ['得点', String(team.runs)],
    ['失点', String(team.runsAllowed)],
  ]
  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3">
      <dl className="grid grid-cols-4 gap-2">
        {items.map(([label, value]) => (
          <div key={label} className="bg-[var(--bg)] rounded-xl py-3 text-center">
            <dt className="text-xs text-[var(--ink-mute)]">{label}</dt>
            <dd className="text-lg font-black text-[var(--ink)] tabular-nums mt-0.5">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[var(--ink-mute)]">勝率は引き分けを除いて計算しています。</p>
    </section>
  )
}

function SortableTable<T extends { playerId: string }>({
  rows,
  columns,
  playerById,
  empty,
}: {
  rows: T[]
  columns: Column<T>[]
  playerById: Map<string, Player>
  empty: string
}) {
  // null は背番号順
  const [sort, setSort] = useState<{ key: string; asc: boolean } | null>(null)

  const byNumber = (a: T, b: T) => {
    const pa = playerById.get(a.playerId)
    const pb = playerById.get(b.playerId)
    if (pa && pb) return comparePlayers(pa, pb)
    return pa ? -1 : pb ? 1 : 0
  }
  const column = sort && columns.find((c) => c.key === sort.key)
  const sorted = [...rows].sort((a, b) => {
    if (column) {
      const va = column.value(a)
      const vb = column.value(b)
      // 記録なし（打数0の打率など）は向きに関係なく下
      if (va === null || vb === null) {
        if (va !== vb) return va === null ? 1 : -1
      } else if (va !== vb) return sort!.asc ? va - vb : vb - va
    }
    return byNumber(a, b)
  })

  function toggle(c: Column<T>) {
    if (sort?.key === c.key) setSort({ key: c.key, asc: !sort.asc })
    else setSort({ key: c.key, asc: !!c.ascending })
  }

  if (rows.length === 0) return <p className="text-sm text-[var(--ink-mute)] text-center py-6">{empty}</p>

  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="text-sm border-collapse whitespace-nowrap">
        <thead>
          <tr className="border-b border-[var(--line)]">
            <th scope="col" className="sticky left-0 z-10 bg-[var(--surface)] text-left text-xs font-bold text-[var(--ink-mute)] pr-3">
              <button type="button" onClick={() => setSort(null)} className="min-h-11 text-left" aria-label="背番号順に並べる">
                選手
              </button>
            </th>
            {columns.map((c) => {
              const active = sort?.key === c.key
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort!.asc ? 'ascending' : 'descending') : undefined}
                  className="text-xs font-bold text-right p-0"
                >
                  <button
                    type="button"
                    onClick={() => toggle(c)}
                    className={`min-h-11 w-full px-2 text-right ${active ? 'text-[var(--green)]' : 'text-[var(--ink-mute)]'}`}
                  >
                    {c.label}
                    {active && <span aria-hidden="true">{sort!.asc ? '▲' : '▼'}</span>}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const p = playerById.get(r.playerId)
            return (
              <tr key={r.playerId} className="border-b border-[var(--line)] last:border-0">
                <th scope="row" className="sticky left-0 z-10 bg-[var(--surface)] text-left font-bold text-[var(--ink)] py-2.5 pr-3">
                  <span className="inline-flex items-center gap-1.5 max-w-[9rem]">
                    {p?.number && <span className="text-xs text-[var(--ink-mute)] tabular-nums">{p.number}</span>}
                    <span className="truncate">{p?.display_name ?? '（名簿にない選手）'}</span>
                    {p?.is_helper && (
                      <span className="shrink-0 text-[10px] font-bold text-[var(--green)] border border-[var(--green)]/40 rounded px-1" title="助っ人">
                        助
                      </span>
                    )}
                  </span>
                </th>
                {columns.map((c) => (
                  <td key={c.key} className={`text-right tabular-nums px-2 py-2.5 ${sort?.key === c.key ? 'font-bold text-[var(--ink)]' : 'text-[var(--ink-sub)]'}`}>
                    {c.show(r)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
