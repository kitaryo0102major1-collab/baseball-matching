// 成績の計算ツール（/tools）の入力項目と計算。計算式は lib/statFormulas.ts（チームの成績 lib/stats.ts と共通）。
// 計算部分（StatCalculator）がブラウザで読み込むので、ページの文言は lib/statToolPages.ts に分けている
import {
  battingAverage,
  earnedRunAverage,
  formatEra,
  formatRate,
  onBasePercentage,
  onBasePlusSlugging,
  sluggingPercentage,
  totalBases,
  walksAndHitsPerInning,
} from './statFormulas'

export const STAT_TOOL_IDS = ['batting-average', 'on-base', 'slugging', 'ops', 'era', 'whip'] as const
export type StatToolId = (typeof STAT_TOOL_IDS)[number]

export function isStatToolId(v: string): v is StatToolId {
  return (STAT_TOOL_IDS as readonly string[]).includes(v)
}

export type FieldKey = 'h' | 'doubles' | 'triples' | 'hr' | 'ab' | 'bb' | 'hbp' | 'sf' | 'er' | 'ip' | 'ph' | 'pbb'

export interface FieldDef {
  key: FieldKey
  label: string
  // 入力欄の下の補足
  hint?: string
  // 空欄を0として計算する項目
  optional?: boolean
}

const F: Record<FieldKey, FieldDef> = {
  h: { key: 'h', label: '安打', hint: '二塁打・三塁打・本塁打も含めた数' },
  doubles: { key: 'doubles', label: 'うち二塁打', optional: true },
  triples: { key: 'triples', label: 'うち三塁打', optional: true },
  hr: { key: 'hr', label: 'うち本塁打', optional: true },
  ab: { key: 'ab', label: '打数', hint: '四死球・犠打・犠飛を除いた数' },
  bb: { key: 'bb', label: '四球', hint: '敬遠も含める', optional: true },
  hbp: { key: 'hbp', label: '死球', optional: true },
  sf: { key: 'sf', label: '犠飛', optional: true },
  er: { key: 'er', label: '自責点' },
  ip: { key: 'ip', label: '投球回', hint: '「5回1/3」「5 1/3」「5.1」のどれでも' },
  ph: { key: 'ph', label: '被安打' },
  pbb: { key: 'pbb', label: '与四球', hint: '敬遠も含める（死球は入れない）' },
}

export const TOOL_FIELDS: Record<StatToolId, FieldDef[]> = {
  'batting-average': [F.h, F.ab],
  'on-base': [F.h, F.bb, F.hbp, F.ab, F.sf],
  slugging: [F.h, F.doubles, F.triples, F.hr, F.ab],
  ops: [F.h, F.doubles, F.triples, F.hr, F.bb, F.hbp, F.ab, F.sf],
  era: [F.er, F.ip],
  whip: [F.ph, F.pbb, F.ip],
}

// 計算例（ページの「計算例」とツールの「例を入れる」で同じ値を使う）
export const TOOL_EXAMPLES: Record<StatToolId, Partial<Record<FieldKey, string>>> = {
  'batting-average': { h: '30', ab: '90' },
  'on-base': { h: '30', bb: '10', hbp: '2', ab: '90', sf: '2' },
  slugging: { h: '30', doubles: '6', triples: '1', hr: '2', ab: '90' },
  ops: { h: '30', doubles: '6', triples: '1', hr: '2', bb: '10', hbp: '2', ab: '90', sf: '2' },
  era: { er: '4', ip: '15回2/3' },
  whip: { ph: '12', pbb: '5', ip: '15回2/3' },
}

export type EraInnings = 7 | 9

export type ToolResult =
  // 入力が足りない
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  // value が null なのは分母が0のとき
  | { kind: 'ok'; value: number | null; text: string; steps: string[] }

// 全角数字なども受け付ける
function normalize(text: string) {
  return text.normalize('NFKC').replace(/⁄/g, '/').trim()
}

// 0以上の整数。空欄は null
export function parseCount(text: string): number | null | 'invalid' {
  const t = normalize(text)
  if (t === '') return null
  if (!/^\d{1,5}$/.test(t)) return 'invalid'
  return Number(t)
}

// 投球回の入力をアウト数にする。「5回1/3」「5 1/3」「5と1/3」「1/3」「5回」「5」「5.1」（＝5回1/3、野球の書き方）
export function parseInnings(text: string): { outs: number } | { error: string } | null {
  const t = normalize(text).replace(/\s+/g, ' ')
  if (t === '') return null
  const dot = t.match(/^(\d{1,4})\.(\d)$/)
  if (dot) {
    const frac = Number(dot[2])
    if (frac > 2) return { error: '小数点の後ろは 0・1・2 で入れてください（5.1 は 5回1/3、5.2 は 5回2/3）' }
    return { outs: Number(dot[1]) * 3 + frac }
  }
  const m = t.match(/^(\d{1,4})? ?回? ?と? ?(?:([0-2]) ?\/ ?3)? ?回?$/)
  if (!m || (m[1] === undefined && m[2] === undefined)) return { error: '投球回は「5回1/3」「5 1/3」「5.1」のように入れてください' }
  return { outs: Number(m[1] ?? 0) * 3 + Number(m[2] ?? 0) }
}

// 「5回1/3」（ツールでの投球回の表示）
export function inningsText(outs: number) {
  const whole = Math.floor(outs / 3)
  const rest = outs % 3
  return rest === 0 ? `${whole}回` : `${whole}回${rest}/3`
}

// 計算式に入れる投球回（5回1/3 → 5.333…）
function inningsNumber(outs: number) {
  return outs % 3 === 0 ? `${outs / 3}` : `${(outs / 3).toFixed(3)}…`
}

const FULL = (s: string) => s.replace(/\+/g, '＋').replace(/\*/g, '×')

export function computeTool(id: StatToolId, values: Partial<Record<FieldKey, string>>, eraInnings: EraInnings = 7): ToolResult {
  const nums: Partial<Record<FieldKey, number>> = {}
  for (const f of TOOL_FIELDS[id]) {
    const raw = values[f.key] ?? ''
    if (f.key === 'ip') {
      const ip = parseInnings(raw)
      if (ip === null) return { kind: 'empty' }
      if ('error' in ip) return { kind: 'error', message: ip.error }
      nums.ip = ip.outs
      continue
    }
    const n = parseCount(raw)
    if (n === 'invalid') return { kind: 'error', message: `${f.label}は0以上の整数で入れてください` }
    if (n === null && !f.optional) return { kind: 'empty' }
    nums[f.key] = n ?? 0
  }
  const v = (k: FieldKey) => nums[k] ?? 0

  if (id === 'batting-average' || id === 'on-base' || id === 'slugging' || id === 'ops') {
    if (v('h') > v('ab')) return { kind: 'error', message: '安打が打数より多くなっています' }
  }
  if (id === 'slugging' || id === 'ops') {
    if (v('doubles') + v('triples') + v('hr') > v('h')) {
      return { kind: 'error', message: '二塁打・三塁打・本塁打の合計が安打より多くなっています（安打には長打も含めます）' }
    }
  }

  const obpParts = { h: v('h'), bb: v('bb'), hbp: v('hbp'), ab: v('ab'), sf: v('sf') }
  const tb = totalBases({ h: v('h'), doubles: v('doubles'), triples: v('triples'), hr: v('hr') })
  const singles = v('h') - v('doubles') - v('triples') - v('hr')
  const tbStep = `塁打 ＝ ${singles}×1＋${v('doubles')}×2＋${v('triples')}×3＋${v('hr')}×4 ＝ ${tb}`

  switch (id) {
    case 'batting-average': {
      const value = battingAverage(v('h'), v('ab'))
      return { kind: 'ok', value, text: formatRate(value), steps: [`${v('h')} ÷ ${v('ab')} ＝ ${formatRate(value)}`] }
    }
    case 'on-base': {
      const value = onBasePercentage(obpParts)
      const { h, bb, hbp, ab, sf } = obpParts
      return {
        kind: 'ok',
        value,
        text: formatRate(value),
        steps: [FULL(`(${h}+${bb}+${hbp}) ÷ (${ab}+${bb}+${hbp}+${sf}) ＝ ${h + bb + hbp} ÷ ${ab + bb + hbp + sf} ＝ ${formatRate(value)}`)],
      }
    }
    case 'slugging': {
      const value = sluggingPercentage(tb, v('ab'))
      return { kind: 'ok', value, text: formatRate(value), steps: [tbStep, `${tb} ÷ ${v('ab')} ＝ ${formatRate(value)}`] }
    }
    case 'ops': {
      const obp = onBasePercentage(obpParts)
      const slg = sluggingPercentage(tb, v('ab'))
      const value = onBasePlusSlugging(obp, slg)
      const { h, bb, hbp, ab, sf } = obpParts
      return {
        kind: 'ok',
        value,
        text: formatRate(value),
        steps: [
          FULL(`出塁率 ＝ (${h}+${bb}+${hbp}) ÷ (${ab}+${bb}+${hbp}+${sf}) ＝ ${formatRate(obp)}`),
          tbStep,
          `長打率 ＝ ${tb} ÷ ${ab} ＝ ${formatRate(slg)}`,
          `OPS ＝ ${formatRate(obp)} ＋ ${formatRate(slg)} ≒ ${formatRate(value)}`,
        ],
      }
    }
    case 'era': {
      const value = earnedRunAverage(v('er'), v('ip'), eraInnings)
      return {
        kind: 'ok',
        value,
        text: formatEra(value),
        steps: [`${v('er')} × ${eraInnings} ÷ ${inningsNumber(v('ip'))}（${inningsText(v('ip'))}） ＝ ${formatEra(value)}`],
      }
    }
    case 'whip': {
      const value = walksAndHitsPerInning(v('ph'), v('pbb'), v('ip'))
      return {
        kind: 'ok',
        value,
        text: formatEra(value),
        steps: [`(${v('ph')}＋${v('pbb')}) ÷ ${inningsNumber(v('ip'))}（${inningsText(v('ip'))}） ＝ ${formatEra(value)}`],
      }
    }
  }
}
