// 成績を公開しているチームのページの構造化データ（JSON-LD）とパンくず
import type { Crumb } from '@/components/Breadcrumbs'
import { breadcrumbJsonLd } from '@/components/Breadcrumbs'
import { gameDateLabel } from './games'
import { publicTeamPaths } from './publicTeam'
import { SITE_URL } from './seo'
import type { Game, TeamProfile } from './types'

// ホーム › チーム一覧 › チーム名 › …（rest の最後が今のページ。path なし）
export function publicTeamCrumbs(team: TeamProfile, rest: Crumb[]): Crumb[] {
  return [{ name: 'ホーム', path: '/' }, { name: 'チーム一覧', path: '/teams' }, { name: team.name, path: publicTeamPaths(team.id).team }, ...rest]
}

export function breadcrumbLd(crumbs: Crumb[], path: string) {
  return breadcrumbJsonLd(crumbs, `${SITE_URL}${path}`, SITE_URL)
}

function teamAddress(team: TeamProfile) {
  return {
    '@type': 'PostalAddress',
    addressCountry: 'JP',
    addressRegion: team.prefecture,
    ...(team.city ? { addressLocality: team.city } : {}),
  }
}

// チームページ（公開チームのみ）の SportsTeam
export function sportsTeamLd(team: TeamProfile) {
  const url = `${SITE_URL}${publicTeamPaths(team.id).team}`
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsTeam',
    name: team.name,
    sport: 'Baseball',
    url,
    ...(team.logo_url ? { logo: team.logo_url } : {}),
    ...(team.description ? { description: team.description } : {}),
    location: {
      '@type': 'Place',
      name: [team.prefecture, team.city].filter(Boolean).join(' '),
      address: teamAddress(team),
    },
  }
}

// 試合ページの SportsEvent。先攻を awayTeam、後攻を homeTeam にする
export function sportsEventLd(input: {
  team: TeamProfile
  game: Pick<Game, 'id' | 'game_date' | 'game_type' | 'tournament_name' | 'venue' | 'batting_first' | 'opponent_name' | 'end_reason'>
  score: { our: number; opponent: number }
  resultLabel: string
  image: string
}) {
  const { team, game, score, resultLabel, image } = input
  const paths = publicTeamPaths(team.id)
  const ours = { '@type': 'SportsTeam', name: team.name, url: `${SITE_URL}${paths.team}` }
  const theirs = { '@type': 'SportsTeam', name: game.opponent_name }
  const [away, home] = game.batting_first ? [ours, theirs] : [theirs, ours]
  const [awayRuns, homeRuns] = game.batting_first ? [score.our, score.opponent] : [score.opponent, score.our]
  const [y] = game.game_date.split('-')
  const kind = game.game_type === '公式戦' ? game.tournament_name || '公式戦' : game.game_type
  const ending = game.end_reason !== '通常' ? `（${game.end_reason}）` : ''
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: `${away.name} vs ${home.name}（${kind}）`,
    description: `${y}年${gameDateLabel(game.game_date)}の${kind}。${away.name} ${awayRuns} - ${homeRuns} ${home.name}で${resultLabel}${ending}。`,
    startDate: game.game_date,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    sport: 'Baseball',
    url: `${SITE_URL}${paths.game(game.id)}`,
    image: `${SITE_URL}${image}`,
    location: {
      '@type': 'Place',
      name: game.venue || [team.prefecture, team.city].filter(Boolean).join(' '),
      address: teamAddress(team),
    },
    awayTeam: away,
    homeTeam: home,
    competitor: [away, home],
    ...(game.game_type === '公式戦' && game.tournament_name ? { superEvent: { '@type': 'SportsEvent', name: game.tournament_name } } : {}),
  }
}
