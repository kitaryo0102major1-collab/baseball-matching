// OGP 画像・シェア画像の共通部品（色・ロゴ・フォント・文字数の調整）。next/og の ImageResponse（Satori）用
import { ImageResponse } from 'next/og'
import { loadJapaneseFont } from '../ogFont'
import { SITE_NAME, SITE_URL } from '../seo'

export const OG_SIZE = { width: 1200, height: 630 } as const

export const OG_COLORS = {
  green: '#14664A',
  greenBg: '#E4EDE7',
  bg: '#F7F4EC',
  surface: '#FFFDF7',
  line: '#E2DCCB',
  ink: '#1B1D1A',
  sub: '#5C584E',
  mute: '#8A8577',
  red: '#A32D2D',
} as const

// 画像の隅に入れる URL（https:// を付けない）
export const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '')

// 「草野球マッチ」のロゴ（ボールのマーク＋サイト名）
export function BrandMark({ size = 40, color = OG_COLORS.ink }: { size?: number; color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <svg width={size} height={size} viewBox="0 0 26 26" style={{ marginRight: Math.round(size * 0.3) }}>
        <circle cx="13" cy="13" r="12" fill={OG_COLORS.green} />
        <path d="M6.2 3.6 C9.6 7.4 9.6 18.6 6.2 22.4" fill="none" stroke={OG_COLORS.bg} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M19.8 3.6 C16.4 7.4 16.4 18.6 19.8 22.4" fill="none" stroke={OG_COLORS.bg} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <div style={{ display: 'flex', fontSize: Math.round(size * 0.62), fontWeight: 900, color }}>{SITE_NAME}</div>
    </div>
  )
}

// 文字の見た目の幅（全角=1、半角=0.55）。Satori では文字の幅を測れないので、これで長さを見積もる
export function textWidth(text: string) {
  let w = 0
  for (const ch of text) w += /[ -~｡-ﾟ]/.test(ch) ? 0.55 : 1
  return w
}

// 幅 max（全角の文字数）に収まるよう末尾を「…」にする
export function fitText(text: string, max: number) {
  if (textWidth(text) <= max) return text
  let out = ''
  for (const ch of text) {
    if (textWidth(out + ch) > max - 1) break
    out += ch
  }
  return `${out}…`
}

// 幅 width（px）に収まる文字の大きさ（min〜max）。長いチーム名は小さくし、それでも入らなければ fitText で切る
export function fitFontSize(text: string, width: number, max: number, min: number) {
  const w = Math.max(textWidth(text), 1)
  return Math.max(min, Math.min(max, Math.floor(width / w)))
}

// 画像を作る。使う文字だけのフォントを読む（text に画像のすべての文字を渡す）
export async function ogImage(element: React.ReactElement, text: string, init?: { headers?: Record<string, string> }) {
  const fonts = await loadJapaneseFont(text + SITE_NAME + SITE_HOST + '0123456789…')
  return new ImageResponse(element, {
    ...OG_SIZE,
    fonts: fonts.map(({ weight, data }) => ({ name: 'Noto Sans JP', data, style: 'normal' as const, weight })),
    headers: init?.headers,
  })
}
