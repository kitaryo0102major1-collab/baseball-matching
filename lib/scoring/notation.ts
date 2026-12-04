// 打席の結果の短い表記（スコアページの打撃の表に出す）。「右安」「遊ゴ」「三振」「四球」「左本」のように、
// 打球方向（なければ最初に処理した守備者）の位置と結果から作る
import type { PaResult, PlateAppearance } from './types'

export const POSITION_SHORT = ['', '投', '捕', '一', '二', '三', '遊', '左', '中', '右']

// 位置が付くときの結果の表記と、位置がないときの表記
const WITH_POSITION: Partial<Record<PaResult, [string, string]>> = {
  単打: ['安', '安打'],
  二塁打: ['２', '二塁打'],
  三塁打: ['３', '三塁打'],
  本塁打: ['本', '本塁打'],
  ゴロ: ['ゴ', 'ゴロ'],
  フライ: ['飛', '飛球'],
  ライナー: ['直', 'ライナー'],
  ファウルフライ: ['邪飛', '邪飛'],
  犠打: ['犠', '犠打'],
  犠飛: ['犠飛', '犠飛'],
  併殺: ['併', '併殺'],
  三重殺: ['三重', '三重殺'],
  失策出塁: ['失', '失策'],
  野選: ['野選', '野選'],
}

const NO_POSITION: Partial<Record<PaResult, string>> = {
  空振り三振: '三振',
  見逃し三振: '見三振',
  振り逃げ: '振逃',
  四球: '四球',
  敬遠: '敬遠',
  死球: '死球',
  打撃妨害: '打妨',
  走塁妨害: '走妨',
}

// 打球の位置（打球方向。なければ守備者の並びの最初の数字）
export function plateHitPosition(pa: Pick<PlateAppearance, 'direction_pos' | 'fielders'>): number | null {
  if (pa.direction_pos) return pa.direction_pos
  const first = pa.fielders?.match(/^[1-9]/)?.[0]
  return first ? Number(first) : null
}

export function plateNotation(pa: Pick<PlateAppearance, 'result' | 'direction_pos' | 'fielders'>): string {
  const plain = NO_POSITION[pa.result]
  if (plain) return plain
  const pair = WITH_POSITION[pa.result]
  if (!pair) return pa.result
  const pos = plateHitPosition(pa)
  return pos ? `${POSITION_SHORT[pos]}${pair[0]}` : pair[1]
}
