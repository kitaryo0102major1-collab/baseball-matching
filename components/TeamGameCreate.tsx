'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { GameInfoInput, PitchCountMode } from '@/lib/types'
import GameInfoForm from './GameInfoForm'

interface Props {
  teamId: string
  // チーム設定のイニング数
  defaultInnings: number
  // チームの区分から決めた球数の数え方の初期値
  defaultPitchCountMode: PitchCountMode
}

export default function TeamGameCreate({ teamId, defaultInnings, defaultPitchCountMode }: Props) {
  const router = useRouter()

  async function create(values: GameInfoInput, memo?: string): Promise<string | null> {
    const sb = createClient()
    const { data, error } = await sb
      .from('games')
      .insert({ ...values, guest_team_name: null, team_id: teamId })
      .select('id')
      .single()
    if (error || !data) return '試合を作成できませんでした。通信状態を確認して、もう一度お試しください。'
    // メモは管理者だけが読める game_memos に置く。失敗しても試合は作成済みなので、試合の画面で入れ直せる
    if (memo) {
      const { error: memoError } = await sb.from('game_memos').insert({ game_id: data.id, memo })
      if (memoError) {
        router.push(`/mypage/games/${data.id}?memo_error=1`)
        return null
      }
    }
    router.push(`/mypage/games/${data.id}`)
    return null
  }

  return (
    <GameInfoForm
      isGuest={false}
      defaultInnings={defaultInnings}
      defaultPitchCountMode={defaultPitchCountMode}
      submitLabel="試合を作成する"
      busyLabel="作成中..."
      initialMemo=""
      onSubmit={create}
    />
  )
}
