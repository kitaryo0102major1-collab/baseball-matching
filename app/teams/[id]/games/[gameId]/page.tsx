import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { supabase } from '@/lib/supabase'
import { gameDateLabel, gameResult, gameScore } from '@/lib/games'
import type { PitchingDecisionRow, PitchingSummaryRow } from '@/lib/gameRecords'
import { toLineupRow } from '@/lib/lineup'
import { getPublicPlayers, getPublicTeam, isUuid, publicTeamPaths, RESULT_LABELS, withoutGuestName } from '@/lib/publicTeam'
import type { PlateAppearance, RunnerEvent } from '@/lib/scoring/types'
import { pageMetadata } from '@/lib/seo'
import type { Game } from '@/lib/types'
import PublicScoreSheet from '@/components/PublicScoreSheet'
import PublicTeamHeader from '@/components/PublicTeamHeader'
import ScoresPromo from '@/components/PublicScoresPromo'

interface Props {
  params: Promise<{ id: string; gameId: string }>
}

// 公開チームの確定した試合だけ（入力中の試合・ほかのチームの試合は null → 404）
const getPublicGame = cache(async (teamId: string, gameId: string) => {
  if (!isUuid(gameId)) return null
  const team = await getPublicTeam(teamId)
  if (!team) return null
  const { data } = await supabase.from('games').select('*').eq('id', gameId).eq('team_id', team.id).eq('status', '確定').maybeSingle()
  const game = data as Game | null
  if (!game) return null
  // 得点（to_base = 'H' の行）はタイトル・説明文にも使う
  const { data: runs } = await supabase.from('runner_events').select('is_offense').eq('game_id', game.id).eq('to_base', 'H')
  const score = gameScore(game, (runs ?? []) as { is_offense: boolean }[])
  return { team, game, score, result: gameResult(game, score) }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, gameId } = await params
  const found = await getPublicGame(id, gameId)
  if (!found) return { title: 'ページが見つかりません', robots: { index: false } }
  const { team, game, score, result } = found
  const [y] = game.game_date.split('-')
  const date = `${y}年${gameDateLabel(game.game_date)}`
  const kind = game.game_type === '公式戦' ? game.tournament_name || '公式戦' : game.game_type
  return pageMetadata({
    title: `${team.name} vs ${game.opponent_name}（${date}）の試合結果`,
    description: `${date}の${kind}「${team.name}」対「${game.opponent_name}」は${score.our}-${score.opponent}で${team.name}の${RESULT_LABELS[result]}。${
      game.venue ? `会場は${game.venue}。` : ''
    }回ごとの得点（スコアボード）と、打撃成績・投手成績を掲載しています。`,
    path: publicTeamPaths(team.id).game(game.id),
  })
}

// 成績を公開しているチームの試合のスコアページ（閲覧だけ）
export default async function PublicTeamGamePage({ params }: Props) {
  const { id, gameId } = await params
  const found = await getPublicGame(id, gameId)
  if (!found) notFound()
  const { team, game } = found
  const paths = publicTeamPaths(team.id)

  const [players, { data: lineups }, { data: pas }, { data: events }, { data: summaries }, { data: decisions }] = await Promise.all([
    getPublicPlayers(team.id),
    supabase.from('game_lineups').select('*').eq('game_id', game.id).order('created_at', { ascending: true }),
    supabase.from('plate_appearances').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('runner_events').select('*').eq('game_id', game.id).order('seq', { ascending: true }),
    supabase.from('pitching_summaries').select('*').eq('game_id', game.id).order('order_no', { ascending: true }),
    supabase.from('pitching_decisions').select('*').eq('game_id', game.id),
  ])

  const rows = (lineups ?? []).map(toLineupRow).map(withoutGuestName)
  const playerById = new Map(players.map((p) => [p.id, p]))
  // 選手名は表示名だけ（助っ人は印付き）
  const names: Record<string, string> = {}
  for (const r of rows) {
    const p = r.player_id ? playerById.get(r.player_id) : null
    names[r.id] = p ? `${p.display_name}${p.is_helper ? '（助）' : ''}` : '—'
  }
  // 出場した選手（個人ページへのリンク。登場順）
  const appeared = [...new Set(rows.map((r) => r.player_id).filter((x): x is string => !!x))]
    .map((pid) => playerById.get(pid))
    .filter((p) => !!p)

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <PublicTeamHeader team={team} current={null} title={`vs ${game.opponent_name}`} />

      <PublicScoreSheet
        game={game}
        teamName={team.name}
        rows={rows}
        names={names}
        pas={(pas ?? []) as PlateAppearance[]}
        events={(events ?? []) as RunnerEvent[]}
        summaries={(summaries ?? []) as PitchingSummaryRow[]}
        decisions={(decisions ?? []) as PitchingDecisionRow[]}
      />

      {appeared.length > 0 && (
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-2">
          <h2 className="text-sm font-bold text-[var(--ink)]">出場した選手の成績</h2>
          <ul className="flex flex-wrap gap-2">
            {appeared.map((p) => (
              <li key={p.id}>
                <Link
                  href={paths.player(p.id)}
                  className="inline-flex items-center gap-1 min-h-9 px-3 rounded-full border border-[var(--line)] text-[13px] text-[var(--ink-sub)] hover:border-[var(--green)]/40 hover:text-[var(--green)]"
                >
                  {p.number && <span className="text-xs text-[var(--ink-mute)] tabular-nums">{p.number}</span>}
                  {p.display_name}
                  {p.is_helper && <span className="text-[10px] font-bold text-[var(--green)]">助</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="text-center">
        <Link href={paths.games} className="text-sm text-[var(--ink-mute)] hover:text-[var(--green)] transition-colors">
          ← 試合結果の一覧へ
        </Link>
      </div>

      <ScoresPromo />
    </div>
  )
}
