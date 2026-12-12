'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { gameDateLabel, seasonLabel } from '@/lib/games'
import {
  filterSpray,
  formatShare,
  gameLogs,
  hasBattingRecord,
  playerSeasons,
  playerStats,
  seasonTable,
  sprayPoints,
  sprayShares,
  type GameLog,
  type SeasonRow,
  type SprayFilter,
  type SprayKind,
  type SprayPoint,
} from '@/lib/playerStats'
import { inningsLabel } from '@/lib/scoring/pitching'
import { BATTING_COLUMNS, PITCHING_COLUMNS, type Column } from '@/lib/statColumns'
import { formatEra, formatRate, type BattingStats, type PitchingStats, type StatsGame } from '@/lib/stats'

interface Props {
  playerId: string
  // この選手が出場した試合（確定）
  games: StatsGame[]
  seasonStartMonth: number
  currentSeason: number
  inningsPerGame: number
  // 試合ごとの記録のリンク先（{gameHrefBase}/{試合のid}）。公開ページは /teams/[id]/games
  gameHrefBase?: string
}

// 'all' は通算
type Season = number | 'all'

const CHIP = 'shrink-0 text-[13px] px-3 min-h-9 rounded-full border transition-colors'
const chipClass = (active: boolean) =>
  `${CHIP} ${active ? 'bg-[var(--green)] text-[var(--bg)] font-bold border-[var(--green)]' : 'bg-[var(--surface)] text-[var(--ink-sub)] border-[var(--line)]'}`

const CARD = 'bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-3'

export default function PlayerStatsView({ playerId, games, seasonStartMonth, currentSeason, inningsPerGame, gameHrefBase = '/mypage/games' }: Props) {
  const seasons = useMemo(() => playerSeasons(games, playerId, seasonStartMonth), [games, playerId, seasonStartMonth])
  const [season, setSeason] = useState<Season>(seasons.includes(currentSeason) ? currentSeason : (seasons[0] ?? 'all'))
  const opts = { seasonStartMonth, inningsPerGame }
  const seasonArg = season === 'all' ? null : season

  const { batting, pitching } = playerStats(games, playerId, seasonArg, opts)
  const table = useMemo(() => seasonTable(games, playerId, { seasonStartMonth, inningsPerGame }), [games, playerId, seasonStartMonth, inningsPerGame])
  const logs = gameLogs(games, playerId, seasonArg, seasonStartMonth)
  const spray = sprayPoints(games, playerId, seasonArg, seasonStartMonth)
  const label = (y: number | null) => (y === null ? '通算' : seasonLabel(y, seasonStartMonth))

  if (seasons.length === 0) {
    return (
      <section className={`${CARD} text-center`}>
        <p className="text-sm text-[var(--ink-sub)]">確定した試合の記録はまだありません。</p>
        <p className="text-xs text-[var(--ink-mute)]">試合に出場して、その試合を確定すると成績が出ます。</p>
      </section>
    )
  }

  const showBatting = hasBattingRecord(batting, pitching)

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="年度">
        {seasons.map((y) => (
          <button key={y} type="button" aria-pressed={season === y} onClick={() => setSeason(y)} className={chipClass(season === y)}>
            {seasonLabel(y, seasonStartMonth)}
          </button>
        ))}
        <button type="button" aria-pressed={season === 'all'} onClick={() => setSeason('all')} className={chipClass(season === 'all')}>
          通算
        </button>
      </div>
      {seasonStartMonth !== 1 && season !== 'all' && <p className="text-xs text-[var(--ink-mute)] -mt-2">年度は{seasonStartMonth}月始まりです（チーム設定）。</p>}

      {!showBatting && !pitching && (
        <p className="text-sm text-[var(--ink-mute)] text-center py-8 bg-[var(--surface)] border border-[var(--line)] rounded-2xl">この期間の記録はありません。</p>
      )}

      {showBatting && <BattingCard b={batting} />}
      {pitching && <PitchingCard p={pitching} inningsPerGame={inningsPerGame} />}

      {(table.batting.length > 0 || table.pitching.length > 0) && (
        <section className={CARD}>
          <h2 className="text-base font-black text-[var(--ink)]">年度別の成績</h2>
          {table.batting.length > 0 && <SeasonTable title="打撃" rows={table.batting} columns={BATTING_COLUMNS} label={label} />}
          {table.pitching.length > 0 && <SeasonTable title="投手" rows={table.pitching} columns={PITCHING_COLUMNS} label={label} />}
        </section>
      )}

      <GameLogs logs={logs} gameHrefBase={gameHrefBase} />

      <SprayChart points={spray} />
    </div>
  )
}

function BigNumbers({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-4 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="bg-[var(--bg)] rounded-xl py-3 text-center">
          <dt className="text-xs text-[var(--ink-mute)]">{k}</dt>
          <dd className="text-xl font-black text-[var(--ink)] tabular-nums mt-0.5">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

// 全項目（成績の画面と同じ列・同じ表示）
function AllItems<T>({ row, columns }: { row: T; columns: Column<T>[] }) {
  return (
    <dl className="grid grid-cols-4 sm:grid-cols-6 gap-x-2 gap-y-1.5 text-center">
      {columns.map((c) => (
        <div key={c.key} className="border-b border-[var(--line)] pb-1">
          <dt className="text-[11px] text-[var(--ink-mute)]">{c.label}</dt>
          <dd className="text-sm font-bold text-[var(--ink)] tabular-nums">{c.show(row)}</dd>
        </div>
      ))}
    </dl>
  )
}

function BattingCard({ b }: { b: BattingStats }) {
  const split = (avg: number | null, ab: number, h: number) => (ab > 0 ? `${formatRate(avg)}（${ab}-${h}）` : '-')
  return (
    <section className={CARD}>
      <h2 className="text-base font-black text-[var(--ink)]">打撃</h2>
      <BigNumbers
        items={[
          ['打率', formatRate(b.avg)],
          ['本塁打', String(b.hr)],
          ['打点', String(b.rbi)],
          ['OPS', formatRate(b.ops)],
        ]}
      />
      <AllItems row={b} columns={BATTING_COLUMNS} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            ['得点圏', split(b.rispAvg, b.rispAb, b.rispH)],
            ['対右投手', split(b.vsRAvg, b.vsRAb, b.vsRH)],
            ['対左投手', split(b.vsLAvg, b.vsLAb, b.vsLH)],
          ] as [string, string][]
        ).map(([k, v]) => (
          <div key={k} className="bg-[var(--bg)] rounded-xl py-2">
            <dt className="text-xs text-[var(--ink-mute)]">{k}</dt>
            <dd className="text-sm font-bold text-[var(--ink)] tabular-nums mt-0.5">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[var(--ink-mute)]">
        得点圏は走者が二塁・三塁にいる打席、対右・対左は相手投手の左右別の打率です（かっこ内は打数-安打）。打席の記録から計算し、記録がないときは「-」です。
      </p>
    </section>
  )
}

function PitchingCard({ p, inningsPerGame }: { p: PitchingStats; inningsPerGame: number }) {
  return (
    <section className={CARD}>
      <h2 className="text-base font-black text-[var(--ink)]">投手</h2>
      <BigNumbers
        items={[
          ['防御率', formatEra(p.era)],
          ['勝敗', `${p.w}勝${p.l}敗`],
          ['奪三振', String(p.so)],
          ['WHIP', formatEra(p.whip)],
        ]}
      />
      <AllItems row={p} columns={PITCHING_COLUMNS} />
      <p className="text-xs text-[var(--ink-mute)]">防御率・奪三振率・与四球率は{inningsPerGame}回で換算しています（チーム設定のイニング数）。</p>
    </section>
  )
}

function SeasonTable<T>({ title, rows, columns, label }: { title: string; rows: SeasonRow<T>[]; columns: Column<T>[]; label: (y: number | null) => string }) {
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-bold text-[var(--ink-sub)]">{title}</h3>
      <div className="overflow-x-auto -mx-4 px-4">
        <table className="text-sm border-collapse whitespace-nowrap">
          <thead>
            <tr className="border-b border-[var(--line)]">
              <th scope="col" className="sticky left-0 z-10 bg-[var(--surface)] text-left text-xs font-bold text-[var(--ink-mute)] py-2 pr-3">
                年度
              </th>
              {columns.map((c) => (
                <th key={c.key} scope="col" className="text-xs font-bold text-right text-[var(--ink-mute)] px-2 py-2">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const total = r.season === null
              return (
                <tr key={r.season ?? 'all'} className={`border-b border-[var(--line)] last:border-0 ${total ? 'bg-[var(--bg)]' : ''}`}>
                  <th scope="row" className={`sticky left-0 z-10 text-left font-bold text-[var(--ink)] py-2.5 pr-3 ${total ? 'bg-[var(--bg)]' : 'bg-[var(--surface)]'}`}>
                    {label(r.season)}
                  </th>
                  {columns.map((c) => (
                    <td key={c.key} className={`text-right tabular-nums px-2 py-2.5 ${total ? 'font-bold text-[var(--ink)]' : 'text-[var(--ink-sub)]'}`}>
                      {c.show(r.stats)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const DECISION_LABEL = { W: '勝', L: '敗', S: 'S', H: 'H' } as const
const HIT_RESULTS = new Set(['単打', '二塁打', '三塁打', '本塁打'])

function pitchingSummary(p: NonNullable<GameLog['pitching']>) {
  const parts = [`${inningsLabel(p.outs)}回`, `打者${p.bf}`, `被安打${p.h}`, `奪三振${p.so}`, `四死球${p.bb + p.hbp}`, `失点${p.r}（自責${p.er}）`]
  return parts.join(' ')
}

function GameLogs({ logs, gameHrefBase }: { logs: GameLog[]; gameHrefBase: string }) {
  return (
    <section className={CARD}>
      <h2 className="text-base font-black text-[var(--ink)]">試合ごとの記録</h2>
      {logs.length === 0 ? (
        <p className="text-sm text-[var(--ink-mute)] text-center py-4">この期間の確定した試合はありません。</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] -mx-1">
          {logs.map((l) => (
            <li key={l.gameId}>
              <Link href={`${gameHrefBase}/${l.gameId}`} className="flex items-start gap-2 px-1 py-3 rounded-lg hover:bg-[var(--bg)] transition-colors">
                <span className="flex-1 min-w-0 space-y-1.5">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-bold text-[var(--ink)] tabular-nums">{gameDateLabel(l.date)}</span>
                    <span className="text-sm text-[var(--ink)] truncate">vs {l.opponent || '相手'}</span>
                    <span className="text-xs text-[var(--ink-mute)] truncate">{l.gameType === '公式戦' && l.tournament ? l.tournament : l.gameType}</span>
                  </span>
                  {l.plates.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {l.plates.map((p) => (
                        <span
                          key={p.id}
                          className={`text-xs px-1.5 py-0.5 rounded border tabular-nums ${
                            HIT_RESULTS.has(p.result) ? 'text-[var(--green)] border-[var(--green)]/40 bg-[var(--green-bg)] font-bold' : 'text-[var(--ink-sub)] border-[var(--line)]'
                          }`}
                        >
                          {p.label}
                        </span>
                      ))}
                    </span>
                  )}
                  {l.pitching && (
                    <span className="block text-xs text-[var(--ink-sub)]">
                      <span className="font-bold text-[var(--ink)]">投手</span> {pitchingSummary(l.pitching)}
                      {l.pitching.decisions.length > 0 && (
                        <span className="ml-1 font-bold text-[var(--green)]">{l.pitching.decisions.map((d) => DECISION_LABEL[d]).join('・')}</span>
                      )}
                    </span>
                  )}
                  {l.plates.length === 0 && !l.pitching && <span className="block text-xs text-[var(--ink-mute)]">打席なし（守備・代走で出場）</span>}
                </span>
                <span className="text-[var(--ink-mute)] shrink-0 pt-0.5" aria-hidden>
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const SPRAY_COLORS: Record<SprayKind, string> = { hit: 'var(--green)', out: '#9A968A', error: 'var(--clay)' }
const SPRAY_FILTERS: [SprayFilter, string][] = [
  ['all', '全打球'],
  ['hit', '安打だけ'],
  ['ground', 'ゴロ'],
  ['air', 'フライ・ライナー'],
]

function SprayChart({ points }: { points: SprayPoint[] }) {
  const [filter, setFilter] = useState<SprayFilter>('all')
  const shown = filterSpray(points, filter)
  const shares = sprayShares(shown)

  return (
    <section className={CARD}>
      <h2 className="text-base font-black text-[var(--ink)]">打球方向の分布図</h2>
      {points.length === 0 ? (
        <p className="text-sm text-[var(--ink-mute)] text-center py-6">打球方向を記録すると表示されます</p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="打球の種類">
            {SPRAY_FILTERS.map(([f, text]) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={chipClass(filter === f)}>
                {text}
              </button>
            ))}
          </div>
          {/* 打席入力のグラウンド図と同じ座標（viewBox 0〜100） */}
          <svg viewBox="0 0 100 100" className="w-full max-w-[20rem] mx-auto block" role="img" aria-label={`打球方向の分布図（${shown.length}球）`}>
            <path d="M50 97 L2 49 A48 48 0 0 1 98 49 Z" fill="var(--green-bg)" stroke="var(--line)" />
            <path d="M50 92 L70 70 L50 48 L30 70 Z" fill="#E9DCC6" stroke="var(--line)" />
            {shown.map((p) => (
              <circle key={p.id} cx={p.x * 100} cy={p.y * 100} r="2" fill={SPRAY_COLORS[p.kind]} fillOpacity="0.85" stroke="var(--surface)" strokeWidth="0.4">
                <title>{p.label}</title>
              </circle>
            ))}
          </svg>
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[var(--ink-sub)]">
            {(
              [
                ['hit', '安打'],
                ['out', 'アウト'],
                ['error', '失策出塁'],
              ] as [SprayKind, string][]
            ).map(([k, text]) => (
              <li key={k} className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: SPRAY_COLORS[k] }} aria-hidden />
                {text}
              </li>
            ))}
          </ul>
          {shown.length === 0 ? (
            <p className="text-sm text-[var(--ink-mute)] text-center">この条件の打球はありません。</p>
          ) : (
            <dl className="grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['left', '左方向'],
                  ['center', '中方向'],
                  ['right', '右方向'],
                ] as const
              ).map(([side, text]) => (
                <div key={side} className="bg-[var(--bg)] rounded-xl py-2">
                  <dt className="text-xs text-[var(--ink-mute)]">{text}</dt>
                  <dd className="text-lg font-black text-[var(--ink)] tabular-nums">{formatShare(shares[side].share)}</dd>
                  <dd className="text-[11px] text-[var(--ink-mute)] tabular-nums">{shares[side].n}球</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="text-xs text-[var(--ink-mute)]">
            打球方向の位置を記録した{points.length}打席です。左＝三・遊・左、中＝投・捕・中、右＝一・二・右の方向。安打・失策出塁は打球の種類を記録しないため、ゴロ・フライ・ライナーの絞り込みには入りません。
          </p>
        </>
      )}
    </section>
  )
}
