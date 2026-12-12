import Link from 'next/link'
// スコア機能の紹介ページへ（公開ページ共通の下部）
export default function ScoresPromo() {
  return (
    <Link
      href="/scores"
      className="block bg-[var(--surface)] border border-[var(--line)] rounded-2xl px-5 py-4 hover:border-[var(--green)]/40 transition-colors"
    >
      <p className="text-sm font-bold text-[var(--ink)]">草野球のスコアを、スマホで無料でつける</p>
      <p className="text-xs text-[var(--ink-sub)] mt-1">試合結果と成績は草野球マッチのスコア機能で記録しています →</p>
    </Link>
  )
}
