// ゲストで記録した試合をチームに取り込むための共通処理（クライアント用）。
// 対象は、この端末に編集用トークンがある（自分で作った・編集用リンクで開いた）、まだ取り込まれていない試合。
import { supabase } from '@/lib/supabase'
import { hasPendingDraft } from '@/lib/gameRecords'
import { readGuestGames } from '@/lib/guestGames'

export interface ImportableGame {
  id: string
  token: string
  game_date: string | null
  guest_team_name: string | null
  opponent_name: string | null
  status: '入力中' | '確定' | null
  our_runs: number | null
  opponent_runs: number | null
  updated_at: string
  // 端末に送っていない記録がある（送信が終わるまで取り込めない）
  pending: boolean
}

// 端末にトークンがなければ通信しない。取り込み済み・削除済みの試合は返さない
export async function listImportableGames(): Promise<ImportableGame[]> {
  const stored = readGuestGames()
  if (stored.length === 0) return []
  const { data, error } = await supabase.rpc('list_guest_games', { p_game_ids: stored.slice(0, 50).map((g) => g.id) })
  if (error) throw error
  const rows = (data ?? []) as (Omit<ImportableGame, 'token' | 'pending'> & { imported: boolean })[]
  return stored
    .map((s) => {
      const row = rows.find((r) => r.id === s.id)
      if (!row || row.imported) return null
      const { imported: _imported, ...rest } = row
      return { ...rest, token: s.token, pending: hasPendingDraft(s.id) }
    })
    .filter((g): g is ImportableGame => g !== null)
    .sort((a, b) => (b.game_date ?? '').localeCompare(a.game_date ?? '') || b.updated_at.localeCompare(a.updated_at))
}

// 取り込まれた試合か（/scores/[id] で、非公開チームに取り込まれて読めないときの表示に使う）
export async function isImportedGame(gameId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('list_guest_games', { p_game_ids: [gameId] })
  if (error) throw error
  return ((data ?? []) as { id: string; imported: boolean }[]).some((r) => r.id === gameId && r.imported)
}

// 打順の名前の比較用（前後の空白と全角・半角スペースの違いを無視する）
export function normalizeName(name: string) {
  return name.replace(/[\s　]+/g, '').normalize('NFKC')
}
