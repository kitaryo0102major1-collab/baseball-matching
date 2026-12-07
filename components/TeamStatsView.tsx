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
  formatQualify,
  formatRate,
  isQualifiedBatter,
  isQualifiedPitcher,
  qualification,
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
  // 規定打席・規定投球回の倍率（チーム設定）
  qualifyPaRate: number
  qualifyIpRate: number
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
  // 率の列（打率・防御率など）。並び替えると規定未満の選手を下に回す
  rate?: boolean
  // 「詳しく」のときだけ出す列
  detail?: boolean
}

function rateColumn<T>(key: string, label: string, value: (row: T) => number | null, format: (v: number | null) => string, extra: Partial<Column<T>> = {}): Column<T> {
  return { key, label, value, show: (r) => format(value(r)), rate: true, ...extra }
}

const BATTING_COLUMNS: Column<BattingStats>[] = [
  rateColumn('avg', '打率', (b) => b.avg, formatRate),
  rateColumn('obp', '出塁率', (b) => b.obp, formatRate, { detail: true }),
  rateColumn('slg', '長打率', (b) => b.slg, formatRate, { detail: true }),
  rateColumn('ops', 'OPS', (b) => b.ops, formatRate, { detail: true }),
  rateColumn('rispAvg', '得点圏', (b) => b.rispAvg, formatRate, { detail: true }),
  rateColumn('vsRAvg', '対右', (b) => b.vsRAvg, formatRate, { detail: true }),
  rateColumn('vsLAvg', '対左', (b) => b.vsLAvg, formatRate, { detail: true }),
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
  rateColumn('era', '防御率', (p) => p.era, formatEra, { ascending: true }),
  rateColumn('whip', 'WHIP', (p) => p.whip, formatEra, { ascending: true, detail: true }),
  rateColumn('k9', '奪三振率', (p) => p.k9, formatEra, { detail: true }),
  rateColumn('bb9', '与四球率', (p) => p.bb9, formatEra, { ascending: true, detail: true }),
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

export default function TeamStatsView({ games, players, seasonStartMonth, currentSeason, inningsPerGame, qualifyPaRate, qualifyIpRate }: Props) {
  const seasons = useMemo(() => seasonsOf(games, seasonStartMonth), [games, seasonStartMonth])
  const [season, setSeason] = useState<Season>(seasons.includes(currentSeason) ? currentSeason : (seasons[0] ?? 'all'))
  const [kind, setKind] = useState<Kind>({ type: 'all' })
  const [tab, setTab] = useState<Tab>('batting')
  const [withHelpers, setWithHelpers] = useState(false)
  // 「詳しく」は出塁率・OPS・得点圏・WHIP などの列も出す
  const [detail, setDetail] = useState(false)
  const [qualifiedOnly, setQualifiedOnly] = useState(false)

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
  // 規定は、この期間・種類で確定した試合の数から
  const q = qualification(filtered.length, qualifyPaRate, qualifyIpRate)
  const battingQualified = (b: BattingStats) => isQualifiedBatter(b, q)
  const pitchingQualified = (p: PitchingStats) => isQualifiedPitcher(p, q)
  const battingRows = visible(stats.batting).filter((b) => !qualifiedOnly || battingQualified(b))
  const pitchingRows = visible(stats.pitching).filter((p) => !qualifiedOnly || pitchingQualified(p))
  const shownColumns = <T,>(columns: Column<T>[]) => columns.filter((c) => detail || !c.detail)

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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="grid grid-cols-2 gap-1 bg-[var(--bg)] border border-[var(--line)] rounded-lg p-0.5" role="group" aria-label="表示する列">
              {(
                [
                  [false, '基本'],
                  [true, '詳しく'],
                ] as [boolean, string][]
              ).map(([d, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={detail === d}
                  onClick={() => setDetail(d)}
                  className={`min-h-9 px-3 rounded-md text-[13px] font-bold transition-colors ${
                    detail === d ? 'bg-[var(--surface)] text-[var(--green)] shadow-sm' : 'text-[var(--ink-sub)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-[var(--ink-sub)] min-h-11 cursor-pointer w-fit">
              <input type="checkbox" checked={qualifiedOnly} onChange={(e) => setQualifiedOnly(e.target.checked)} className="w-4 h-4 accent-[var(--green)]" />
              規定以上だけ
            </label>
            {hasHelpers && (
              <label className="flex items-center gap-2 text-sm text-[var(--ink-sub)] min-h-11 cursor-pointer w-fit">
                <input type="checkbox" checked={withHelpers} onChange={(e) => setWithHelpers(e.target.checked)} className="w-4 h-4 accent-[var(--green)]" />
                助っ人も含める
              </label>
            )}
          </div>
          <p className="text-sm font-bold text-[var(--ink)]">
            {tab === 'batting'
              ? `規定打席 ${formatQualify(q.pa)}（${q.games}試合×${q.paRate.toFixed(1)}）`
              : `規定投球回 ${formatQualify(q.ip)}（${q.games}試合×${q.ipRate.toFixed(1)}）`}
          </p>
          {tab === 'batting' ? (
            <SortableTable
              key="batting"
              rows={battingRows}
              columns={shownColumns(BATTING_COLUMNS)}
              playerById={playerById}
              qualified={qualifiedOnly ? null : battingQualified}
              empty={qualifiedOnly && visible(stats.batting).length > 0 ? '規定打席に達した選手はいません。' : '打席の記録はありません。'}
            />
          ) : (
            <SortableTable
              key="pitching"
              rows={pitchingRows}
              columns={shownColumns(PITCHING_COLUMNS)}
              playerById={playerById}
              qualified={qualifiedOnly ? null : pitchingQualified}
              empty={qualifiedOnly && visible(stats.pitching).length > 0 ? '規定投球回に達した選手はいません。' : '投手の記録はありません。'}
            />
          )}
          <div className="text-xs text-[var(--ink-mute)] space-y-1">
            {tab === 'batting' && detail && (
              <p>得点圏は走者が二塁・三塁にいる打席の打率、対右・対左は相手投手の左右別の打率です（打席の記録から計算）。</p>
            )}
            {tab === 'pitching' && (
              <p>
                {detail ? '防御率・奪三振率・与四球率' : '防御率'}は{inningsPerGame}回で換算しています（チーム設定のイニング数）。
              </p>
            )}
            <p>
              確定した{filtered.length}試合の成績です。列名を押すと並び替えます。
              {!qualifiedOnly && '率の列で並び替えると、規定に達していない選手は下に並びます。'}
            </p>
          </div>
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
  qualified,
  empty,
}: {
  rows: T[]
  columns: Column<T>[]
  playerById: Map<string, Player>
  // 規定に達しているか。率の列で並び替えるとき、達していない選手を下に回す（null なら回さない）
  qualified: ((row: T) => boolean) | null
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
      if (column.rate && qualified) {
        const qa = qualified(a)
        if (qa !== qualified(b)) return qa ? -1 : 1
      }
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
