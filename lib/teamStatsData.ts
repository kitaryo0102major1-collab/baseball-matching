// チームの確定した試合を、成績の集計（lib/stats.ts）の形で読む（サーバー専用）。
// 成績の画面（/mypage/stats）と選手の個人ページ（/mypage/stats/players/[id]）、公開ページ（/teams/[id]/...）で共通。
// 公開ページは匿名クライアントで読む（RLS で成績を公開しているチームの行だけ返る）
import type { SupabaseClient } from '@supabase/supabase-js'
import { toLineupRow } from './lineup'
import type { PlateAppearance, RunnerEvent } from './scoring/types'
import type { StatsGame } from './stats'

type Supabase = SupabaseClient

// 1回で返る行数には上限（1000行）があるので、ページを分けてすべて読む
const PAGE = 1000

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

export async function loadTeamStatsGames(supabase: Supabase, teamId: string): Promise<StatsGame[]> {
  const [{ data: games }, lineups, pas, events, summaries, decisions] = await Promise.all([
    supabase
      .from('games')
      .select(
        'id, game_date, game_type, tournament_name, opponent_name, status, batting_first, lineup_size, defense_mode, opponent_innings, scheduled_innings, end_reason, forfeit_result'
      )
      .eq('team_id', teamId)
      .eq('status', '確定')
      .order('game_date', { ascending: true }),
    readAll(supabase, 'game_lineups', teamId),
    readAll(supabase, 'plate_appearances', teamId),
    readAll(supabase, 'runner_events', teamId),
    readAll(supabase, 'pitching_summaries', teamId),
    readAll(supabase, 'pitching_decisions', teamId),
  ])

  const lineupsOf = byGame(lineups)
  const pasOf = byGame(pas)
  const eventsOf = byGame(events)
  const summariesOf = byGame(summaries)
  const decisionsOf = byGame(decisions)
  const bySeq = (a: { seq: number }, b: { seq: number }) => a.seq - b.seq
  return ((games ?? []) as StatsGame['game'][]).map((g) => ({
    game: g,
    lineups: (lineupsOf.get(g.id) ?? []).map(toLineupRow).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    pas: ((pasOf.get(g.id) ?? []) as unknown as PlateAppearance[]).sort(bySeq),
    events: ((eventsOf.get(g.id) ?? []) as unknown as RunnerEvent[]).sort(bySeq),
    summaries: (summariesOf.get(g.id) ?? []) as unknown as StatsGame['summaries'],
    decisions: (decisionsOf.get(g.id) ?? []) as unknown as StatsGame['decisions'],
  }))
}
