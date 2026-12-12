'use client'

import { recordsFromServer, type PitchingDecisionRow, type PitchingSummaryRow } from '@/lib/gameRecords'
import type { LineupRow } from '@/lib/lineup'
import type { PlateAppearance, RunnerEvent } from '@/lib/scoring/types'
import type { Game } from '@/lib/types'
import ScoreSheet from './ScoreSheet'

interface Props {
  game: Game
  teamName: string
  rows: LineupRow[]
  // 出場の行の id → 表示名（本名は渡さない。助っ人は印付き）
  names: Record<string, string>
  pas: PlateAppearance[]
  events: RunnerEvent[]
  summaries: PitchingSummaryRow[]
  decisions: PitchingDecisionRow[]
}

// 成績を公開しているチームの試合のスコアページ（/teams/[id]/games/[gameId]）。閲覧だけ（編集のボタンは出さない）
export default function PublicScoreSheet({ game, teamName, rows, names, pas, events, summaries, decisions }: Props) {
  const records = recordsFromServer(game, rows, pas, events, summaries, decisions)
  return (
    <ScoreSheet
      game={game}
      ourName={teamName}
      opponentName={game.opponent_name}
      records={records}
      nameOf={(id) => (id ? (names[id] ?? '—') : '—')}
    />
  )
}
