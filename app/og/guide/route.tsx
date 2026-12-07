import { ImageResponse } from 'next/og'
import { loadJapaneseFont } from '@/lib/ogFont'

// スコアブックの書き方ガイド（/guide/scorebook 以下の4記事）共通の OGP 画像。ビルド時に1回だけ作る
export const dynamic = 'force-static'

const GREEN = '#14664A'
const GREEN_BG = '#E4EDE7'
const BG = '#F7F4EC'
const SURFACE = '#FFFDF7'
const LINE = '#E2DCCB'
const INK = '#1B1D1A'
const MUTE = '#8A8577'
const RED = '#C0392B'

const BRAND = '草野球マッチ'
const HEADLINE_1 = 'スコアブックの'
const HEADLINE_2 = '書き方ガイド'
const BADGES = ['書き方入門', '記号一覧', '自責点', '打点・犠打・犠飛']
// 記入例のマス
const BOXES = [
  { label: '遊ゴロ', mark: '6-3', out: 'Ⅰ', run: false, path: '' },
  { label: '左前安打', mark: '7H', out: '', run: true, path: 'M45 102 L82 65 L45 28 L8 65 Z' },
]

export async function GET() {
  const text = BRAND + HEADLINE_1 + HEADLINE_2 + BADGES.join('') + BOXES.map((b) => b.label + b.mark + b.out).join('') + '記入例'
  const fonts = await loadJapaneseFont(text)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          backgroundColor: BG,
          padding: '64px 72px',
          fontFamily: 'Noto Sans JP',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 36 }}>
            <svg width="56" height="56" viewBox="0 0 26 26" style={{ marginRight: 16 }}>
              <circle cx="13" cy="13" r="12" fill={GREEN} />
              <path d="M6.2 3.6 C9.6 7.4 9.6 18.6 6.2 22.4" fill="none" stroke={BG} strokeWidth="1.6" strokeLinecap="round" />
              <path d="M19.8 3.6 C16.4 7.4 16.4 18.6 19.8 22.4" fill="none" stroke={BG} strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <div style={{ display: 'flex', fontSize: 34, fontWeight: 900, color: INK }}>{BRAND}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 60, fontWeight: 900, color: INK, lineHeight: 1.3 }}>{HEADLINE_1}</div>
          <div style={{ display: 'flex', fontSize: 60, fontWeight: 900, color: GREEN, lineHeight: 1.3 }}>{HEADLINE_2}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 36 }}>
            {BADGES.map((b) => (
              <div
                key={b}
                style={{
                  display: 'flex',
                  fontSize: 24,
                  fontWeight: 700,
                  color: GREEN,
                  backgroundColor: GREEN_BG,
                  border: `2px solid ${GREEN}33`,
                  padding: '8px 20px',
                  borderRadius: 999,
                  marginRight: 12,
                  marginBottom: 12,
                }}
              >
                {b}
              </div>
            ))}
          </div>
        </div>

        {/* 記入例のイメージ */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 340,
            marginLeft: 40,
            backgroundColor: SURFACE,
            border: `2px solid ${LINE}`,
            borderRadius: 28,
            padding: '24px 28px',
          }}
        >
          <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: MUTE, marginBottom: 12 }}>記入例</div>
          {BOXES.map((b) => (
            <div key={b.label} style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', position: 'relative', width: 150, height: 150, backgroundColor: '#FFFFFF', border: `2px solid ${INK}` }}>
                <svg width="146" height="146" viewBox="0 20 90 90" style={{ position: 'absolute', left: 0, top: 0 }}>
                  <path d="M45 102 L82 65 L45 28 L8 65 Z" fill="none" stroke="#BBBBBB" strokeWidth="1.5" strokeDasharray="4 3" />
                  {b.path && <path d={b.path} fill="none" stroke={GREEN} strokeWidth="4" />}
                  {b.run && <circle cx="45" cy="65" r="10" fill={GREEN} />}
                </svg>
                <div style={{ display: 'flex', position: 'absolute', right: 10, bottom: 6, fontSize: 30, fontWeight: 900, color: INK }}>{b.mark}</div>
                {b.out && <div style={{ display: 'flex', position: 'absolute', left: 12, bottom: 6, fontSize: 28, fontWeight: 900, color: RED }}>{b.out}</div>}
              </div>
              <div style={{ display: 'flex', fontSize: 26, fontWeight: 700, color: INK, marginLeft: 20 }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: fonts.map(({ weight, data }) => ({ name: 'Noto Sans JP', data, style: 'normal' as const, weight })),
    }
  )
}
