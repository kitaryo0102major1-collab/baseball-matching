import { getPublicTeam } from '@/lib/publicTeam'
import { teamCommonImage } from '@/lib/og/teamImages'

// 成績を公開しているチームの共通の OGP 画像（試合一覧・選手ページ）。非公開のチームは 404（キャッシュしない）
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const team = await getPublicTeam(id)
  if (!team) return new Response('Not Found', { status: 404 })
  return teamCommonImage(team)
}
