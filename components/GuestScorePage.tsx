'use client'

import { useEffect, useState } from 'react'
import { recordsFromServer, type PitchingDecisionRow, type PitchingSummaryRow } from '@/lib/gameRecords'
import { isImportedGame } from '@/lib/guestImport'
import { toLineupRow } from '@/lib/lineup'
import type { PlateAppearance, RunnerEvent } from '@/lib/scoring/types'
import { fetchScoreGame, useGuestGame, type ScoreGame } from '@/lib/useGuestGame'
import { useGuestRecords } from './GuestGameGate'
import ScoreSheet from './ScoreSheet'
import SyncStatus, { ConflictNotice } from './SyncStatus'

// ゲストの試合のスコアページ /scores/[id]。編集用トークンがあれば編集でき、なければ閲覧だけ
export default function GuestScorePage({ gameId }: { gameId: string }) {
  const { state } = useGuestGame(gameId)

  if (state.status === 'loading') return <div className="text-center py-16 text-sm text-[var(--ink-mute)]">読み込み中...</div>
  if (state.status === 'ready') return <Editable gameId={gameId} token={state.token} data={state.data} />
  return <ReadOnly gameId={gameId} />
}

function Editable({ gameId, token, data }: { gameId: string; token: string; data: ScoreGame }) {
  const store = useGuestRecords(gameId, token, data)
  if (!store.ready) return <div className="text-center py-16 text-sm text-[var(--ink-mute)]">読み込み中...</div>
  const rowById = new Map(store.records.lineups.map((r) => [r.id, r]))
  return (
    <>
      {store.conflict && <ConflictNotice onClose={store.dismissConflict} />}
      <ScoreSheet
        game={data.game}
        ourName={data.game.guest_team_name || '自チーム'}
        opponentName={data.game.opponent_name}
        records={store.records}
        nameOf={(id) => (id ? rowById.get(id)?.guest_name ?? '—' : '—')}
        commit={store.commit}
        inputHref={`/scores/${gameId}/input`}
        lineupHref={`/scores/${gameId}/lineup`}
        isGuest
        statusSlot={<SyncStatus state={store.syncState} pending={store.pending} />}
      />
    </>
  )
}

// 閲覧だけ（編集のボタンは出さない）。チームに取り込まれた試合も、成績を公開していれば見られる
function ReadOnly({ gameId }: { gameId: string }) {
  const [data, setData] = useState<ScoreGame | null | undefined>(undefined)
  const [imported, setImported] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetchScoreGame(gameId)
      .then(async (d) => {
        // 読めないとき、成績を公開していないチームに取り込まれた試合なら、そのことだけを出す
        if (d === null) setImported(await isImportedGame(gameId))
        setData(d)
      })
      .catch(() => setFailed(true))
  }, [gameId])

  if (failed) return <p className="text-sm text-[var(--ink-sub)] text-center py-10">読み込めませんでした。通信状態を確認して、ページを開き直してください。</p>
  if (data === undefined) return <div className="text-center py-16 text-sm text-[var(--ink-mute)]">読み込み中...</div>
  if (data === null && imported) return <p className="text-sm text-[var(--ink-sub)] text-center py-10">この試合はチームに取り込まれました</p>
  if (data === null) return <p className="text-sm text-[var(--ink-sub)] text-center py-10">試合が見つかりません。削除されたか、非公開の可能性があります。</p>

  const lineups = data.lineups as (Record<string, unknown> & { id: string; name?: string | null })[]
  const nameById = new Map(lineups.map((l) => [l.id, (l.name as string | null) ?? '—']))
  const records = recordsFromServer(
    data.game,
    lineups.map(toLineupRow),
    data.plate_appearances as unknown as PlateAppearance[],
    data.runner_events as unknown as RunnerEvent[],
    data.pitching_summaries as unknown as PitchingSummaryRow[],
    data.pitching_decisions as unknown as PitchingDecisionRow[]
  )
  return (
    <ScoreSheet
      game={data.game}
      ourName={data.game.team_name || data.game.guest_team_name || '自チーム'}
      opponentName={data.game.opponent_name}
      records={records}
      nameOf={(id) => (id ? nameById.get(id) ?? '—' : '—')}
    />
  )
}
