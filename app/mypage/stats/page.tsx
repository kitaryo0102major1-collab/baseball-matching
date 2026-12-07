import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import { DEFAULT_INNINGS, DEFAULT_QUALIFY_IP_RATE, DEFAULT_QUALIFY_PA_RATE, seasonYear } from '@/lib/games'
import { toLineupRow } from '@/lib/lineup'
import { todayJST } from '@/lib/dates'
import type { PlateAppearance, RunnerEvent } from '@/lib/scoring/types'
import type { StatsGame } from '@/lib/stats'
import type { Player } from '@/lib/types'
import TeamSwitcher from '@/components/TeamSwitcher'
import TeamStatsView from '@/components/TeamStatsView'

export const metadata = pageMetadata({ title: '成績', path: '/mypage/stats', noindex: true })

// 1回で返る行数には上限（1000行）があるので、ページを分けてすべて読む
const PAGE = 1000

type Supabase = Awaited<ReturnType<typeof requireMyTeams>>['supabase']

async function readAll(supabase: Supabase, table: string, teamId: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = []
  for (let from = 0; ; from += PAGE) {
    // 確定したこのチームの試合の行だけ（games と結んで絞る）
    const { data, error } = await supabase
      .from(table)
      .select('*, games!inner(team_id, status)')
      .eq('games.team_id', teamId)
      .eq('games.status', '確定')
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw error
    const rows = (data ?? []) as Record<string, unknown>[]
    for (const { games: _games, ...row } of rows) out.push(row)
    if (rows.length < PAGE) return out
  }
}

function byGame<T extends Record<string, unknown>>(rows: T[]) {
  const map = new Map<string, T[]>()
  for (const r of rows) {
    const id = String(r.game_id)
    map.set(id, [...(map.get(id) ?? []), r])
  }
  return map
}

// チームの基本成績（打撃・投手・チーム）。確定した試合だけを集計する
export default async function TeamStatsPage() {
  const { supabase, teams, selectedTeam: team } = await requireMyTeams()
  if (!team) redirect('/mypage/team/new')

  const [{ data: games }, { data: players }, lineups, pas, events, summaries, decisions] = await Promise.all([
    supabase
      .from('games')
      .select(
        'id, game_date, game_type, tournament_name, status, batting_first, lineup_size, defense_mode, opponent_innings, scheduled_innings, end_reason, forfeit_result'
      )
      .eq('team_id', team.id)
      .eq('status', '確定')
      .order('game_date', { ascending: true }),
    // 退団した選手も、その年度に出場していれば表に出す
    supabase.from('players').select('*').eq('team_id', team.id),
    readAll(supabase, 'game_lineups', team.id),
    readAll(supabase, 'plate_appearances', team.id),
    readAll(supabase, 'runner_events', team.id),
    readAll(supabase, 'pitching_summaries', team.id),
    readAll(supabase, 'pitching_decisions', team.id),
  ])

  const lineupsOf = byGame(lineups)
  const pasOf = byGame(pas)
  const eventsOf = byGame(events)
  const summariesOf = byGame(summaries)
  const decisionsOf = byGame(decisions)
  const bySeq = (a: { seq: number }, b: { seq: number }) => a.seq - b.seq
  const statsGames: StatsGame[] = ((games ?? []) as StatsGame['game'][]).map((g) => ({
    game: g,
    lineups: (lineupsOf.get(g.id) ?? []).map(toLineupRow).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    pas: ((pasOf.get(g.id) ?? []) as unknown as PlateAppearance[]).sort(bySeq),
    events: ((eventsOf.get(g.id) ?? []) as unknown as RunnerEvent[]).sort(bySeq),
    summaries: (summariesOf.get(g.id) ?? []) as unknown as StatsGame['summaries'],
    decisions: (decisionsOf.get(g.id) ?? []) as unknown as StatsGame['decisions'],
  }))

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
