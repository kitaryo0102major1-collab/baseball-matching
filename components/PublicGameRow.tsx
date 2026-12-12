import Link from 'next/link'
import { gameDateLabel } from '@/lib/games'
import { RESULT_LABELS, type GameSummary } from '@/lib/publicTeam'

const RESULT_STYLES = {
  勝: 'text-white bg-[var(--green)] border-[var(--green)]',
  敗: 'text-white bg-[#A32D2D] border-[#A32D2D]',
  分: 'text-[var(--ink-sub)] bg-[var(--bg)] border-[var(--line)]',
} as const

// 公開ページの試合の1行（勝敗・日付・相手・スコア）。試合一覧とチームページの「最近の試合」で共通
export default function PublicGameRow({ game: g, href }: { game: GameSummary; href: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-1 py-3 hover:bg-[var(--bg)] rounded-lg transition-colors">
      <span
        className={`w-9 h-9 shrink-0 rounded-full border flex items-center justify-center text-sm font-black ${RESULT_STYLES[g.result]}`}
        aria-label={RESULT_LABELS[g.result]}
      >
        {g.result}
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5 text-xs text-[var(--ink-mute)]">
          <span className="shrink-0">{gameDateLabel(g.date)}</span>
          <span className="truncate">{g.gameType === '公式戦' ? g.tournament || '公式戦' : g.gameType}</span>
          {g.endReason !== '通常' && <span className="shrink-0">（{g.endReason}）</span>}
        </span>
        <span className="block text-sm font-bold text-[var(--ink)] truncate mt-0.5">vs {g.opponent || '相手'}</span>
      </span>
      <span className="text-base font-black text-[var(--ink)] tabular-nums shrink-0">
        {g.score.our} - {g.score.opponent}
      </span>
    </Link>
  )
}
