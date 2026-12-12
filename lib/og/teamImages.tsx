// 成績を公開しているチームの OGP 画像: 共通画像（試合一覧・選手ページ）と成績ページの画像
import type { TeamProfile } from '../types'
import { BrandMark, fitFontSize, fitText, OG_COLORS as C, ogImage, SITE_HOST } from './brand'

function TeamMark({ name }: { name: string }) {
  return (
    <div
      style={{
        display: 'flex',
        width: 88,
        height: 88,
        borderRadius: 999,
        backgroundColor: C.green,
        color: '#FFFFFF',
        fontSize: 46,
        fontWeight: 900,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 24,
        flexShrink: 0,
      }}
    >
      {[...name][0] ?? ''}
    </div>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: C.bg,
        padding: '44px 64px',
        fontFamily: 'Noto Sans JP',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <BrandMark size={44} />
        <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, color: C.mute }}>{SITE_HOST}</div>
      </div>
      {children}
    </div>
  )
}

const area = (team: TeamProfile) => [team.prefecture, team.city].filter(Boolean).join(' ')

function TeamTitle({ team, width }: { team: TeamProfile; width: number }) {
  const name = fitText(team.name, 22)
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <TeamMark name={team.name} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: fitFontSize(name, width, 64, 30), fontWeight: 900, color: C.ink, lineHeight: 1.2 }}>{name}</div>
        <div style={{ display: 'flex', fontSize: 26, fontWeight: 700, color: C.sub, marginTop: 6 }}>{`${area(team)}の草野球チーム`}</div>
      </div>
    </div>
  )
}

// 試合一覧・選手ページ共通
export async function teamCommonImage(team: TeamProfile) {
  const badges = ['試合結果', 'チーム成績', '個人成績', 'ランキング']
  const name = fitText(team.name, 22)
  return ogImage(
    <Frame>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center' }}>
        <TeamTitle team={team} width={960} />
        <div style={{ display: 'flex', marginTop: 44 }}>
          {badges.map((b) => (
            <div
              key={b}
              style={{
                display: 'flex',
                fontSize: 30,
                fontWeight: 700,
                color: C.green,
                backgroundColor: C.greenBg,
                border: `2px solid ${C.green}33`,
                padding: '10px 26px',
                borderRadius: 999,
                marginRight: 16,
              }}
            >
              {b}
            </div>
          ))}
        </div>
      </div>
    </Frame>,
    name + [...team.name][0] + area(team) + 'の草野球チーム' + badges.join('')
  )
}

export interface StatsImageData {
  seasonLabel: string
  games: number
  w: number
  l: number
  d: number
  pct: string
  // ランキング1位（部門名・選手名（同率は複数）・値）
  leaders: { title: string; names: string[]; value: string }[]
}

// 成績ページ
export async function teamStatsImage(team: TeamProfile, d: StatsImageData) {
  const leaders = d.leaders.map((l) => ({ ...l, name: !l.names.length ? '該当なし' : l.names.length === 1 ? fitText(l.names[0], 8) : `${fitText(l.names[0], 6)} ほか${l.names.length - 1}人` }))
  const record = d.games ? `${d.w}勝${d.l}敗${d.d}分` : '試合なし'
  return ogImage(
    <Frame>
      <div style={{ display: 'flex', marginTop: 34 }}>
        <TeamTitle team={team} width={960} />
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 30 }}>
        <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: C.sub, marginRight: 24, marginBottom: 10 }}>{`${d.seasonLabel}の成績`}</div>
        <div style={{ display: 'flex', fontSize: 72, fontWeight: 900, color: C.ink, lineHeight: 1 }}>{record}</div>
        {d.games > 0 && (
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 900, color: C.green, marginLeft: 28, marginBottom: 6 }}>{`勝率 ${d.pct}`}</div>
        )}
      </div>
      <div style={{ display: 'flex', marginTop: 34 }}>
        {leaders.map((l, i) => (
          <div
            key={l.title}
            style={{
              display: 'flex',
              flexDirection: 'column',
              width: 344,
              marginLeft: i === 0 ? 0 : 20,
              backgroundColor: C.surface,
              border: `2px solid ${C.line}`,
              borderRadius: 24,
              padding: '18px 24px',
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: C.mute }}>{l.title}</div>
            <div style={{ display: 'flex', fontSize: fitFontSize(l.name, 296, 34, 22), fontWeight: 900, color: C.ink, marginTop: 6 }}>{l.name}</div>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 900, color: C.green, marginTop: 4 }}>{l.names.length ? l.value : '—'}</div>
          </div>
        ))}
      </div>
    </Frame>,
    fitText(team.name, 22) +
      [...team.name][0] +
      area(team) +
      'の草野球チーム成績勝敗分率試合なし該当なし—・ほか人' +
      d.seasonLabel +
      leaders.map((l) => l.title + l.name + l.value).join('')
  )
}
