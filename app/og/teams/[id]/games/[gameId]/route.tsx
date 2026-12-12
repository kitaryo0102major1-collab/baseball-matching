import { getPublicGame } from '@/lib/publicTeam'
import { scoreboardFromRecords, scoreboardImage } from '@/lib/og/scoreboardImage'

// 成績を公開しているチームの試合の OGP 画像（スコアボード）。非公開のチーム・入力中の試合・ゲストの試合は 404。
// キャッシュはしない（Next.js の初期値 max-age=0）ので、非公開にするとすぐ 404 になる
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; gameId: string }> }) {
  const { id, gameId } = await params
  const found = await getPublicGame(id, gameId)
  if (!found) return new Response('Not Found', { status: 404 })
  const { team, game, rows, pas, events, summaries } = found
  return scoreboardImage(
    scoreboardFromRecords({
      game: { ...game, opponent_lineup_size: game.opponent_lineup.length },
      ourName: team.name,
      rows,
      pas,
      events,
      summaries,
    })
  )
}
