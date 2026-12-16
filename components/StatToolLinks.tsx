import Link from 'next/link'
import type { StatToolId } from '@/lib/statTools'
import { STAT_TOOL_PAGES } from '@/lib/statToolPages'
import { GUIDE_ARTICLES, SCORE_RECORDING_GUIDE } from '@/lib/scorebookGuide'

// 計算ツールのページ下部: ほかのツールへのリンク（current があるとき）、スコアブックの書き方ガイド、スコア機能の案内
export default function StatToolLinks({ current }: { current?: StatToolId }) {
  const others = STAT_TOOL_PAGES.filter((p) => p.id !== current)
  // ガイドは入門と、このツールに関係する記事
  const guides = GUIDE_ARTICLES.filter((a) => a.id === 'intro' || (current !== undefined && a.tools.includes(current)))
  return (
    <div className="space-y-8">
      {current && (
      <section className="space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">ほかの計算ツール</h2>
        <ul className="grid grid-cols-2 gap-2">
          {others.map((p) => (
            <li key={p.id}>
              <Link
                href={`/tools/${p.id}`}
                className="block h-full bg-[var(--surface)] border border-[var(--line)] rounded-xl px-3 py-3 hover:border-[var(--green)]/50 transition-colors"
              >
                <span className="block text-sm font-bold text-[var(--ink)]">{p.name}の計算</span>
                <span className="block text-[11px] text-[var(--ink-mute)] mt-0.5 leading-snug">{p.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/tools" className="inline-block text-sm text-[var(--green)] font-bold underline">
          計算ツールの一覧
        </Link>
      </section>
      )}

      <section className="space-y-2">
        <h2 className="text-base font-black text-[var(--ink)]">スコアブックの書き方</h2>
        <ul className="space-y-1.5 text-sm">
          {guides.map((a) => (
            <li key={a.id}>
              <Link href={a.path} className="text-[var(--green)] font-bold underline">
                {a.name}
              </Link>
            </li>
          ))}
          <li>
            <Link href={SCORE_RECORDING_GUIDE.path} className="text-[var(--green)] font-bold underline">
              スマホでスコアを記録する方法（紙との違い）
            </Link>
          </li>
        </ul>
      </section>

      <section className="bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-2xl p-4 space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">全試合の成績を自動で計算するなら</h2>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">
          草野球マッチのスコア機能なら、1打席ずつボタンで記録するだけで、打率・出塁率・長打率・OPS・防御率・WHIP を自動で計算します。登録不要・無料です。
        </p>
        <Link
          href="/scores"
          className="block text-center bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          スコア機能を見る
        </Link>
      </section>
    </div>
  )
}
