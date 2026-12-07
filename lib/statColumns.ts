// 成績の表の列（打撃・投手）。成績の画面（TeamStatsView）と選手の個人ページ（PlayerStatsView）で共通
import { inningsLabel } from './scoring/pitching'
import { formatEra, formatRate, type BattingStats, type PitchingStats } from './stats'

export interface Column<T> {
  key: string
  label: string
  value: (row: T) => number | null
  show: (row: T) => string
  // 小さいほど良い（防御率）は昇順から
  ascending?: boolean
  // 率の列（打率・防御率など）。並び替えると規定未満の選手を下に回す
  rate?: boolean
  // 「詳しく」のときだけ出す列
  detail?: boolean
}

function rateColumn<T>(key: string, label: string, value: (row: T) => number | null, format: (v: number | null) => string, extra: Partial<Column<T>> = {}): Column<T> {
  return { key, label, value, show: (r) => format(value(r)), rate: true, ...extra }
}

export const BATTING_COLUMNS: Column<BattingStats>[] = [
  rateColumn('avg', '打率', (b) => b.avg, formatRate),
  rateColumn('obp', '出塁率', (b) => b.obp, formatRate, { detail: true }),
  rateColumn('slg', '長打率', (b) => b.slg, formatRate, { detail: true }),
  rateColumn('ops', 'OPS', (b) => b.ops, formatRate, { detail: true }),
  rateColumn('rispAvg', '得点圏', (b) => b.rispAvg, formatRate, { detail: true }),
  rateColumn('vsRAvg', '対右', (b) => b.vsRAvg, formatRate, { detail: true }),
  rateColumn('vsLAvg', '対左', (b) => b.vsLAvg, formatRate, { detail: true }),
  ...(
    [
      ['g', '試合'],
      ['pa', '打席'],
      ['ab', '打数'],
      ['h', '安打'],
      ['doubles', '二塁打'],
      ['triples', '三塁打'],
      ['hr', '本塁打'],
      ['tb', '塁打'],
      ['rbi', '打点'],
      ['r', '得点'],
      ['so', '三振'],
      ['bb', '四球'],
      ['hbp', '死球'],
      ['sh', '犠打'],
      ['sf', '犠飛'],
      ['sb', '盗塁'],
      ['cs', '盗塁死'],
      ['gidp', '併殺打'],
      ['e', '失策'],
    ] as [keyof BattingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (b: BattingStats) => b[k] as number, show: (b: BattingStats) => String(b[k]) })),
]

export const PITCHING_COLUMNS: Column<PitchingStats>[] = [
  rateColumn('era', '防御率', (p) => p.era, formatEra, { ascending: true }),
  rateColumn('whip', 'WHIP', (p) => p.whip, formatEra, { ascending: true, detail: true }),
  rateColumn('k9', '奪三振率', (p) => p.k9, formatEra, { detail: true }),
  rateColumn('bb9', '与四球率', (p) => p.bb9, formatEra, { ascending: true, detail: true }),
  ...(
    [
      ['g', '登板'],
      ['gs', '先発'],
      ['w', '勝'],
      ['l', '敗'],
      ['sv', 'S'],
      ['hld', 'H'],
    ] as [keyof PitchingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (p: PitchingStats) => p[k] as number, show: (p: PitchingStats) => String(p[k]) })),
  { key: 'outs', label: '投球回', value: (p) => p.outs, show: (p) => inningsLabel(p.outs) },
  ...(
    [
      ['bf', '打者'],
      ['h', '被安打'],
      ['hr', '被本塁打'],
      ['r', '失点'],
      ['er', '自責点'],
      ['so', '奪三振'],
      ['bb', '与四球'],
      ['hbp', '与死球'],
    ] as [keyof PitchingStats, string][]
  ).map(([k, label]) => ({ key: k, label, value: (p: PitchingStats) => p[k] as number, show: (p: PitchingStats) => String(p[k]) })),
]
