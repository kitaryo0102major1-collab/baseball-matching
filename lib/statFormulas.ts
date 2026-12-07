// 成績の計算式（docs/score-spec.md「2. 用語とルール」）。チームの成績（lib/stats.ts）と計算ツール（/tools）で同じ関数を使う。
// 分母が0のときは null（表示は「-」）。ほかのファイルを import しない（計算ツールのページに余計な JavaScript を読み込まないため）

// 打率＝安打÷打数
export function battingAverage(h: number, ab: number): number | null {
  return ab > 0 ? h / ab : null
}

// 出塁率＝(安打＋四球＋死球)÷(打数＋四球＋死球＋犠飛)。四球には敬遠を含む
export function onBasePercentage(v: { h: number; bb: number; hbp: number; ab: number; sf: number }): number | null {
  const den = v.ab + v.bb + v.hbp + v.sf
  return den > 0 ? (v.h + v.bb + v.hbp) / den : null
}

// 塁打＝単打×1＋二塁打×2＋三塁打×3＋本塁打×4（安打に二塁打・三塁打・本塁打を含めて数えた場合の式）
export function totalBases(v: { h: number; doubles: number; triples: number; hr: number }): number {
  return v.h + v.doubles + v.triples * 2 + v.hr * 3
}

// 長打率＝塁打÷打数
export function sluggingPercentage(tb: number, ab: number): number | null {
  return ab > 0 ? tb / ab : null
}

// OPS＝出塁率＋長打率（どちらかが出せないときは null）
export function onBasePlusSlugging(obp: number | null, slg: number | null): number | null {
  return obp === null || slg === null ? null : obp + slg
}

// 防御率＝自責点×N÷投球回（投球回＝アウト数÷3、N は1試合のイニング数）
export function earnedRunAverage(er: number, outs: number, inningsPerGame: number): number | null {
  return outs > 0 ? (er * inningsPerGame * 3) / outs : null
}

// WHIP＝(被安打＋与四球)÷投球回
export function walksAndHitsPerInning(h: number, bb: number, outs: number): number | null {
  return outs > 0 ? ((h + bb) * 3) / outs : null
}

// 奪三振率＝奪三振×N÷投球回（N は1試合のイニング数）
export function strikeoutsPerGame(so: number, outs: number, inningsPerGame: number): number | null {
  return outs > 0 ? (so * inningsPerGame * 3) / outs : null
}

// 与四球率＝与四球×N÷投球回
export function walksPerGame(bb: number, outs: number, inningsPerGame: number): number | null {
  return outs > 0 ? (bb * inningsPerGame * 3) / outs : null
}

// 打率・出塁率・長打率・OPS「.333」（1以上は「1.083」）
export function formatRate(v: number | null) {
  if (v === null) return '-'
  const s = v.toFixed(3)
  return s.startsWith('0') ? s.slice(1) : s
}

// 防御率・WHIP・奪三振率・与四球率「2.57」
export function formatEra(v: number | null) {
  return v === null ? '-' : v.toFixed(2)
}
