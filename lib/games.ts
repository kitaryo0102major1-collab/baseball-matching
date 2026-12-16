import type { DefenseMode, Game, GameType, PitchCountMode, TeamCategory } from './types'

export const GAME_TYPES: GameType[] = ['練習試合', '公式戦']

export const DEFENSE_MODES: { value: DefenseMode; label: string; description: string }[] = [
  {
    value: 'summary',
    label: '投手ごとの合計',
    description: '相手の攻撃は、投手ごとの成績と回ごとの得点だけを入れます（手早く記録したいとき）',
  },
  {
    value: 'detailed',
    label: '相手も1打席ずつ',
    description: '相手の打者も1打席ずつ入れます（被打率や自責点まで正確に出せます）',
  },
]

export const DEFAULT_INNINGS = 7
export const MIN_INNINGS = 1
export const MAX_INNINGS = 15
// チーム設定「成績の設定」の初期値と範囲（teams の check 制約と同じ。換算のイニング数は1〜12、倍率は0〜9.9）
export const MAX_STATS_INNINGS = 12
export const DEFAULT_QUALIFY_PA_RATE = 2.0
export const DEFAULT_QUALIFY_IP_RATE = 1.0
export const MAX_QUALIFY_RATE = 9.9
// 打順の人数。9人を超えるのは全員打ち
export const STANDARD_LINEUP_SIZE = 9
export const MAX_LINEUP_SIZE = 30

// 少年野球対応（docs/score-spec.md「9. 少年野球対応」）。値は teams・games の check 制約と同じ
export const TEAM_CATEGORIES: TeamCategory[] = ['一般', '学童', '中学', 'その他']
// 球数を数える区分（新しい試合の初期値を「1球ずつ」にする）
export const YOUTH_CATEGORIES: TeamCategory[] = ['学童', '中学']
export const TEAM_CATEGORY_LABELS: Record<TeamCategory, string> = {
  一般: '一般',
  学童: '学童（小学生）',
  中学: '中学',
  その他: 'その他',
}
export function isYouthCategory(category: TeamCategory | null | undefined) {
  return !!category && YOUTH_CATEGORIES.includes(category)
}
export const PITCH_COUNT_MODES: { value: PitchCountMode; label: string; description: string }[] = [
  { value: 'none', label: '数えない', description: '球数は記録しません' },
  { value: 'per_pitch', label: '1球ずつ', description: 'ボール・ストライク・ファウル・打球を1球ずつ入れます（カウントも出ます）' },
  { value: 'per_pa', label: '打席ごと', description: '打席の結果と一緒に、その打席の球数を入れます' },
]
// 新しい試合の球数の数え方の初期値（学童・中学は1球ずつ）
export function defaultPitchCountMode(category: TeamCategory | null | undefined): PitchCountMode {
  return isYouthCategory(category) ? 'per_pitch' : 'none'
}
// 学年（players.grade）の表示
export const GRADES: { value: number; label: string }[] = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `小${n}` })),
  ...[1, 2, 3].map((n) => ({ value: n + 6, label: `中${n}` })),
]
export function gradeLabel(grade: number | null | undefined) {
  return GRADES.find((g) => g.value === grade)?.label ?? null
}
// 区分を選んだときに入れる球数の上限（null は警告なし）。団体・大会で違うのでチームで変えられる
export const PITCH_LIMIT_PRESETS: Record<
  TeamCategory,
  { day: number | null; week: number | null; dayLower: number | null; weekLower: number | null }
> = {
  一般: { day: null, week: null, dayLower: null, weekLower: null },
  学童: { day: 70, week: 210, dayLower: 60, weekLower: 180 },
  中学: { day: null, week: null, dayLower: null, weekLower: null },
  その他: { day: null, week: null, dayLower: null, weekLower: null },
}
export const DEFAULT_PITCH_WARN_MARGIN = 10
// 低学年（低学年の上限を使う）は4年生以下（players.grade。1〜6=小学、7〜9=中1〜中3）
export const LOWER_GRADE_MAX = 4

export const GAME_TEXT_LIMITS = {
  guest_team_name: 50,
  opponent_name: 50,
  venue: 100,
  tournament_name: 100,
  // チームの試合のメモ（game_memos。チームの管理者だけが読める）
  memo: 1000,
} as const

// 得点は runner_events の to_base = 'H' の行。相手の得点は、合計モードなら回ごとの得点の和
export function gameScore(
  game: Pick<Game, 'defense_mode'> & { opponent_innings: (number | null)[] },
  runs: { is_offense: boolean }[]
): { our: number; opponent: number } {
  const our = runs.filter((r) => r.is_offense).length
  const opponent =
    game.defense_mode === 'summary'
      ? game.opponent_innings.reduce<number>((sum, v) => sum + (v ?? 0), 0)
      : runs.filter((r) => !r.is_offense).length
  return { our, opponent }
}

// 勝敗。没収試合は手で指定した結果、それ以外は得点で決める（同点は引き分け）
export function gameResult(
  game: Pick<Game, 'end_reason' | 'forfeit_result'>,
  score: { our: number; opponent: number }
): '勝' | '敗' | '分' {
  if (game.end_reason === '没収') return game.forfeit_result === '勝ち' ? '勝' : '敗'
  if (score.our > score.opponent) return '勝'
  if (score.our < score.opponent) return '敗'
  return '分'
}

// 年度。開始月より前の試合は前の年度に入る（例: 開始月4月なら 2027-03-10 は 2026年度）
export function seasonYear(date: string, startMonth = 1) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return month >= startMonth ? year : year - 1
}

// 年度の表示。1月始まりなら「2026年」、それ以外は「2026年度」
export function seasonLabel(year: number, startMonth = 1) {
  return startMonth === 1 ? `${year}年` : `${year}年度`
}

// 年度の期間（game_date の範囲。to は含まない）
export function seasonRange(year: number, startMonth = 1) {
  const pad = (m: number) => String(m).padStart(2, '0')
  return {
    from: `${year}-${pad(startMonth)}-01`,
    to: startMonth === 1 ? `${year + 1}-01-01` : `${year + 1}-${pad(startMonth)}-01`,
  }
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

// 「11/23(月)」
export function gameDateLabel(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}/${d}(${weekday})`
}
