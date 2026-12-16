import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { requireMyTeams } from '@/lib/myTeam'
import { DEFAULT_INNINGS } from '@/lib/games'
import { toLineupRow } from '@/lib/lineup'
import type { PitchingDecisionRow, PitchingSummaryRow } from '@/lib/gameRecords'
import type { PlateAppearance, RunnerEvent } from '@/lib/scoring/types'
import type { Game, Player } from '@/lib/types'
import TeamGameManager from '@/components/TeamGameManager'
import TeamScoreSheet from '@/components/TeamScoreSheet'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ memo_error?: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  return pageMetadata({ title: '試合', path: `/mypage/games/${id}`, noindex: true })
}

// チームの試合のスコアページ（スコアボード・打撃・投手、確定、打席の修正）と試合情報の編集
export default async function TeamGamePage({ params, searchParams }: Props) {
  const { id } = await params
  const { memo_error } = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()

  const { supabase, teams, selectedTeam: team } = await requireMyTeams()
  if (!team) redirect('/mypage/team/new')

  const { data } = await supabase.from('games').select('*').eq('id', id).maybeSingle()
  const game = data as Game | null
  if (!game || !teams.some((t) => t.id === game.team_id)) notFound()
  // 選択中のチームを切り替えたら、そのチームの試合一覧へ
  if (game.team_id !== team.id) redirect('/mypage/games')

  const [
    { data: lineups },
    { data: players },
    { data: pas },
    { data: events },
    { data: summaries },
    { data: decisions },
    { data: memoRow },
  ] = await Promise.all([
    supabase.from('game_lineups').select('*').eq('game_id', game.id).order('created_at', { ascending: true }),
    supabase.from('players').select('*').eq('team_id', team.id),
    supabase.from('plate_appearances').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('runner_events').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('pitching_summaries').select('*').eq('game_id', game.id).order('order_no', { ascending: true }),
    supabase.from('pitching_decisions').select('*').eq('game_id', game.id),
    // メモはチームの管理者だけが読める（game_memos）
    supabase.from('game_memos').select('memo').eq('game_id', game.id).maybeSingle(),
  ])

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <div>
        <Link href="/mypage/games" className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← 試合一覧に戻る
        </Link>
        <h1 className="text-xl font-black text-[var(--ink)] mt-3 break-words">vs {game.opponent_name}</h1>
        <p className="text-sm text-[var(--ink-sub)] mt-1 break-words">{team.name}</p>
      </div>
      {/* 試合情報を保存すると updated_at が変わり、記録を読み直す */}
      <TeamScoreSheet
        key={game.updated_at}
        game={game}
        teamName={team.name}
        rows={(lineups ?? []).map(toLineupRow)}
        players={(players ?? []) as Player[]}
        pas={(pas ?? []) as PlateAppearance[]}
        events={(events ?? []) as RunnerEvent[]}
        summaries={(summaries ?? []) as PitchingSummaryRow[]}
        decisions={(decisions ?? []) as PitchingDecisionRow[]}
      />
      <TeamGameManager
        key={game.id}
        game={game}
        teamName={team.name}
        defaultInnings={team.innings_per_game ?? DEFAULT_INNINGS}
        memo={(memoRow?.memo as string | undefined) ?? ''}
        memoError={memo_error === '1'}
      />
    </div>
  )
}
