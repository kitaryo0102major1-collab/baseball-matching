import { getServerSideSitemap, type ISitemapField } from 'next-sitemap'
import { supabase } from '@/lib/supabase'
import { publicTeamPaths } from '@/lib/publicTeam'
import { SITE_URL } from '@/lib/seo'

// 成績を公開しているチームのページの sitemap（robots.txt から参照。next-sitemap.config.js の additionalSitemaps）。
// チームが公開・非公開を切り替えるので、ビルド時ではなくアクセス時に作り、1時間ごとに作り直す。
// 匿名クライアントで読むので、非公開のチーム・ゲストの試合は RLS で返らない（stats_public でも絞る）
export const revalidate = 3600

const PAGE = 1000

async function readPages<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1)
    if (error) throw error
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

export async function GET() {
  const teams = await readPages<{ id: string; updated_at: string }>((from, to) =>
    supabase.from('team_profiles').select('id, updated_at').eq('stats_public', true).order('id').range(from, to)
  )
  const teamIds = teams.map((t) => t.id)

  const fields: ISitemapField[] = []
  const url = (path: string) => `${SITE_URL}${path}`

  if (teamIds.length > 0) {
    // 確定した試合と、確定した試合に出場した選手
    const [games, lineups] = await Promise.all([
      readPages<{ id: string; team_id: string; updated_at: string }>((from, to) =>
        supabase.from('games').select('id, team_id, updated_at').in('team_id', teamIds).eq('status', '確定').order('id').range(from, to)
      ),
      readPages<{ player_id: string | null; games: { team_id: string } }>((from, to) =>
        supabase
          .from('game_lineups')
          .select('player_id, games!inner(team_id, status)')
          .in('games.team_id', teamIds)
          .eq('games.status', '確定')
          .order('id')
          .range(from, to)
      ),
    ])

    const lastGameAt = new Map<string, string>()
    for (const g of games) if ((lastGameAt.get(g.team_id) ?? '') < g.updated_at) lastGameAt.set(g.team_id, g.updated_at)

    for (const t of teams) {
      const paths = publicTeamPaths(t.id)
      const lastmod = lastGameAt.get(t.id) ?? t.updated_at
      fields.push({ loc: url(paths.team), lastmod: t.updated_at, changefreq: 'weekly', priority: 0.6 })
      fields.push({ loc: url(paths.games), lastmod, changefreq: 'weekly', priority: 0.6 })
      fields.push({ loc: url(paths.stats), lastmod, changefreq: 'weekly', priority: 0.6 })
    }
    for (const g of games) {
      fields.push({ loc: url(publicTeamPaths(g.team_id).game(g.id)), lastmod: g.updated_at, changefreq: 'monthly', priority: 0.5 })
    }
    const players = new Set<string>()
    for (const l of lineups) {
      if (!l.player_id || players.has(l.player_id)) continue
      players.add(l.player_id)
      fields.push({ loc: url(publicTeamPaths(l.games.team_id).player(l.player_id)), changefreq: 'weekly', priority: 0.4 })
    }
  }

  return getServerSideSitemap(fields)
}
