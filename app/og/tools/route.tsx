import { ImageResponse } from 'next/og'
import { loadJapaneseFont } from '@/lib/ogFont'

// 成績の計算ツール（/tools と /tools/*）共通の OGP 画像。ビルド時に1回だけ作る
export const dynamic = 'force-static'

const GREEN = '#14664A'
const GREEN_BG = '#E4EDE7'
const BG = '#F7F4EC'
const SURFACE = '#FFFDF7'
const LINE = '#E2DCCB'
const INK = '#1B1D1A'
const MUTE = '#8A8577'

const BRAND = '草野球マッチ'
const HEADLINE_1 = '打率・防御率を、'
const HEADLINE_2 = 'その場で計算'
const BADGES = ['打率', '出塁率', '長打率', 'OPS', '防御率（7回/9回）', 'WHIP']
const CARD_LABEL = '打率'
const CARD_ROWS = [
  { label: '安打', value: '30' },
  { label: '打数', value: '90' },
]
const CARD_RESULT = '.333'

export async function GET() {
  const text = BRAND + HEADLINE_1 + HEADLINE_2 + BADGES.join('') + CARD_LABEL + CARD_ROWS.map((r) => r.label + r.value).join('') + CARD_RESULT + '÷＝'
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
          <div style={{ display: 'flex', fontSize: 56, fontWeight: 900, color: INK, lineHeight: 1.3 }}>{HEADLINE_1}</div>
          <div style={{ display: 'flex', fontSize: 56, fontWeight: 900, color: GREEN, lineHeight: 1.3 }}>{HEADLINE_2}</div>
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

        {/* 計算のイメージ */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 340,
            marginLeft: 40,
            backgroundColor: SURFACE,
            border: `2px solid ${LINE}`,
            borderRadius: 28,
            padding: '28px 32px',
          }}
        >
          {CARD_ROWS.map((r) => (
            <div key={r.label} style={{ display: 'flex', flexDirection: 'column', marginBottom: 18 }}>
              <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: MUTE, marginBottom: 6 }}>{r.label}</div>
              <div
                style={{
                  display: 'flex',
                  fontSize: 34,
                  fontWeight: 700,
                  color: INK,
                  border: `2px solid ${LINE}`,
                  borderRadius: 14,
                  padding: '6px 18px',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {r.value}
              </div>
            </div>
          ))}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: GREEN_BG,
              borderRadius: 16,
              padding: '14px 20px',
              marginTop: 4,
            }}
          >
            <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: GREEN }}>{CARD_LABEL}</div>
            <div style={{ display: 'flex', fontSize: 60, fontWeight: 900, color: INK, lineHeight: 1.1 }}>{CARD_RESULT}</div>
            <div style={{ display: 'flex', fontSize: 18, color: MUTE, marginTop: 4 }}>30 ÷ 90 ＝ .333</div>
          </div>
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
