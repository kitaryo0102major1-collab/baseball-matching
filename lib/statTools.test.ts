import { describe, expect, it } from 'vitest'
import { computeTool, inningsText, parseCount, parseInnings, TOOL_EXAMPLES } from './statTools'

describe('投球回の入力', () => {
  it.each([
    ['5回1/3', 16],
    ['5 1/3', 16],
    ['5と1/3', 16],
    ['５回２／３', 17],
    ['5.1', 16],
    ['5.2', 17],
    ['5.0', 15],
    ['5回', 15],
    ['5', 15],
    ['1/3', 1],
    ['0', 0],
    [' 12回 ', 36],
  ])('%s → アウト %i', (text, outs) => {
    expect(parseInnings(text)).toEqual({ outs })
  })

  it('空欄は null、読めない値はエラー', () => {
    expect(parseInnings('')).toBeNull()
    expect(parseInnings('5.5')).toHaveProperty('error')
    expect(parseInnings('5回4/3')).toHaveProperty('error')
    expect(parseInnings('abc')).toHaveProperty('error')
    expect(parseInnings('回')).toHaveProperty('error')
  })

  it('表示', () => {
    expect([inningsText(16), inningsText(15), inningsText(1)]).toEqual(['5回1/3', '5回', '0回1/3'])
  })
})

describe('数の入力', () => {
  it('全角も受け付け、整数以外はエラー', () => {
    expect([parseCount('３０'), parseCount(''), parseCount('1.5'), parseCount('-1')]).toEqual([30, null, 'invalid', 'invalid'])
  })
})

describe('計算ツール', () => {
  it('計算例', () => {
    const text = (r: ReturnType<typeof computeTool>) => (r.kind === 'ok' ? r.text : r.kind)
    expect(text(computeTool('batting-average', TOOL_EXAMPLES['batting-average']))).toBe('.333')
    expect(text(computeTool('on-base', TOOL_EXAMPLES['on-base']))).toBe('.404')
    expect(text(computeTool('slugging', TOOL_EXAMPLES.slugging))).toBe('.489')
    expect(text(computeTool('ops', TOOL_EXAMPLES.ops))).toBe('.893')
    expect(text(computeTool('era', TOOL_EXAMPLES.era, 7))).toBe('1.79')
    expect(text(computeTool('era', TOOL_EXAMPLES.era, 9))).toBe('2.30')
    expect(text(computeTool('whip', TOOL_EXAMPLES.whip))).toBe('1.09')
  })

  it('入力が足りないとき・おかしいとき', () => {
    expect(computeTool('batting-average', { h: '3' }).kind).toBe('empty')
    expect(computeTool('batting-average', { h: '5', ab: '3' }).kind).toBe('error')
    expect(computeTool('slugging', { h: '2', hr: '3', ab: '10' }).kind).toBe('error')
    expect(computeTool('era', { er: '2', ip: '5.4' }).kind).toBe('error')
    // 任意の項目は空欄なら0
    expect(computeTool('on-base', { h: '3', ab: '10' })).toMatchObject({ kind: 'ok', text: '.300' })
  })

  it('分母が0なら「-」', () => {
    expect(computeTool('batting-average', { h: '0', ab: '0' })).toMatchObject({ kind: 'ok', value: null, text: '-' })
    expect(computeTool('era', { er: '1', ip: '0' })).toMatchObject({ kind: 'ok', value: null, text: '-' })
    // 打数0でも四球があれば出塁率は出る（OPS は長打率が出ないので「-」）
    expect(computeTool('on-base', { h: '0', ab: '0', bb: '2' })).toMatchObject({ text: '1.000' })
    expect(computeTool('ops', { h: '0', ab: '0', bb: '2' })).toMatchObject({ text: '-' })
  })
})
