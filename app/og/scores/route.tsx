import { ImageResponse } from 'next/og'
import { loadJapaneseFont } from '@/lib/ogFont'

// スコア機能の紹介ページ（/scores）専用の OGP 画像。ビルド時に1回だけ作る
export const dynamic = 'force-static'

const GREEN = '#14664A'
const GREEN_BG = '#E4EDE7'
const BG = '#F7F4EC'
const SURFACE = '#FFFDF7'
const LINE = '#E2DCCB'
const INK = '#1B1D1A'
const MUTE = '#8A8577'
const CLAY = '#C2622F'

const HEADLINE_1 = '草野球のスコアを、'
const HEADLINE_2 = 'スマホで無料でつける'
const BADGES = ['登録不要', '1打席ずつボタンで入力', '打率・防御率を自動計算']
const BRAND = '草野球マッチ'
const BUTTON = 'ヒット'
const SCORE_ROWS = [
  { name: 'ベアーズ', runs: ['1', '0', '2', '0', '1'], total: '4' },
  { name: 'クラブ', runs: ['0', '2', '0', '1', '0'], total: '3' },
]
const SCORE_LABELS = ['チーム', '1', '2', '3', '4', '5', '計']

export async function GET() {
  const text = BUTTON + HEADLINE_1 + HEADLINE_2 + BADGES.join('') + BRAND + SCORE_ROWS.map((r) => r.name).join('') + SCORE_LABELS.join('') + '0123456789'
  const fonts = await loadJapaneseFont(text)

  const cell = { display: 'flex', width: 46, justifyContent: 'center' } as const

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
          <div style={{ display: 'flex', fontSize: 52, fontWeight: 900, color: INK, lineHeight: 1.3 }}>{HEADLINE_1}</div>
          <div style={{ display: 'flex', fontSize: 52, fontWeight: 900, color: GREEN, lineHeight: 1.3 }}>{HEADLINE_2}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 40 }}>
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

        {/* スコアボードのイメージ */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 440,
            marginLeft: 40,
            backgroundColor: SURFACE,
            border: `2px solid ${LINE}`,
            borderRadius: 28,
            padding: '28px 28px',
          }}
        >
          <div style={{ display: 'flex', fontSize: 20, fontWeight: 700, color: MUTE, paddingBottom: 12, borderBottom: `2px solid ${LINE}` }}>
            <div style={{ display: 'flex', width: 120 }}>{SCORE_LABELS[0]}</div>
            {SCORE_LABELS.slice(1).map((l) => (
              <div key={l} style={cell}>
                {l}
              </div>
            ))}
          </div>
          {SCORE_ROWS.map((r) => (
            <div key={r.name} style={{ display: 'flex', fontSize: 26, fontWeight: 700, color: INK, paddingTop: 16 }}>
              <div style={{ display: 'flex', width: 120 }}>{r.name}</div>
              {r.runs.map((n, i) => (
                <div key={i} style={cell}>
                  {n}
                </div>
              ))}
              <div style={{ ...cell, fontWeight: 900, color: GREEN }}>{r.total}</div>
            </div>
          ))}
          <div style={{ display: 'flex', marginTop: 28, alignItems: 'center' }}>
            {[true, false, false].map((on, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  marginRight: 8,
                  backgroundColor: on ? CLAY : 'transparent',
                  border: `2px solid ${on ? CLAY : LINE}`,
                }}
              />
            ))}
            <div style={{ display: 'flex', flex: 1 }} />
            <div
              style={{
                display: 'flex',
                fontSize: 22,
                fontWeight: 700,
                color: SURFACE,
                backgroundColor: GREEN,
                padding: '10px 24px',
                borderRadius: 14,
              }}
            >
              {BUTTON}
            </div>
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
