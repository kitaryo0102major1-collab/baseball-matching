import Link from 'next/link'
import type { ReactNode } from 'react'
import { GUIDE_ARTICLES, GUIDE_MODIFIED, GUIDE_PUBLISHED, SCORE_RECORDING_GUIDE, guideArticle, type GuideArticleId } from '@/lib/scorebookGuide'
import { SITE_NAME, SITE_URL } from '@/lib/seo'
import { STAT_TOOL_PAGES } from '@/lib/statToolPages'
import Breadcrumbs, { breadcrumbJsonLd, type Crumb } from '@/components/Breadcrumbs'

export interface TocItem {
  id: string
  title: string
}

// スコアブックの書き方ガイドの記事の枠（静的ページ）。目次・前後の記事・スコア機能の案内・関連する計算ツール・構造化データ
export default function GuideArticle({
  id,
  toc,
  scoreCta,
  scoreCtaTitle = 'この記録はスコア機能なら自動で付きます',
  children,
}: {
  id: GuideArticleId
  toc: TocItem[]
  // 「スコア機能なら自動で付きます」の説明（記事ごと）
  scoreCta: string
  scoreCtaTitle?: string
  children: ReactNode
}) {
  const article = guideArticle(id)
  const index = GUIDE_ARTICLES.findIndex((a) => a.id === id)
  const prev = GUIDE_ARTICLES[index - 1]
  const next = GUIDE_ARTICLES[index + 1]
  const url = `${SITE_URL}${article.path}`
  // 書き方ガイドの続き物でない記事（index が -1）は前後の記事を出さず、パンくずはスコア機能の紹介ページの下
  const inSeries = index >= 0
  const crumbs: Crumb[] = !inSeries
    ? [{ name: 'ホーム', path: '/' }, { name: 'スコア機能', path: '/scores' }, { name: article.name }]
    : id === 'intro'
      ? [{ name: 'ホーム', path: '/' }, { name: 'スコアブックの書き方' }]
      : [{ name: 'ホーム', path: '/' }, { name: 'スコアブックの書き方', path: '/guide/scorebook' }, { name: article.name }]
  const tools = article.tools.map((t) => STAT_TOOL_PAGES.find((p) => p.id === t)!)

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.h1,
      description: article.description,
      url,
      mainEntityOfPage: url,
      inLanguage: 'ja',
      datePublished: article.published ?? GUIDE_PUBLISHED,
      dateModified: article.modified ?? GUIDE_MODIFIED,
      image: `${SITE_URL}${article.image ?? '/og/guide'}`,
      author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
      isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
    },
    breadcrumbJsonLd(crumbs, url, SITE_URL),
  ]

  return (
    <article className="max-w-md mx-auto px-4 py-6 space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '<') }} />

      <header className="space-y-3">
        <Breadcrumbs items={crumbs} />
        <h1 className="text-2xl font-black text-[var(--ink)]">{article.h1}</h1>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">{article.lead}</p>
      </header>

      <nav aria-label="目次" className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl px-4 py-3">
        <p className="text-sm font-black text-[var(--ink)] mb-2">目次</p>
        <ol className="list-decimal pl-5 space-y-1.5 text-sm">
          {toc.map((t) => (
            <li key={t.id}>
              <a href={`#${t.id}`} className="text-[var(--green)] underline">
                {t.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-10">{children}</div>

      <section className="bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-2xl p-4 space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">{scoreCtaTitle}</h2>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">{scoreCta}</p>
        <Link
          href="/scores"
          className="block text-center bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          スコア機能を見る（登録不要・無料）
        </Link>
        {id !== SCORE_RECORDING_GUIDE.id && (
          <Link href={SCORE_RECORDING_GUIDE.path} className="block text-center text-sm text-[var(--green)] font-bold underline">
            スマホでスコアを記録する方法（紙との違い）
          </Link>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">関連する計算ツール</h2>
        <ul className="grid grid-cols-2 gap-2">
          {tools.map((p) => (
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

      {inSeries && (
      <nav aria-label="前後の記事" className="grid grid-cols-2 gap-2">
        {prev ? (
          <Link href={prev.path} className="bg-[var(--surface)] border border-[var(--line)] rounded-xl px-3 py-3 hover:border-[var(--green)]/50">
            <span className="block text-[11px] text-[var(--ink-mute)]">‹ 前の記事</span>
            <span className="block text-sm font-bold text-[var(--ink)] leading-snug">{prev.name}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={next.path} className="bg-[var(--surface)] border border-[var(--line)] rounded-xl px-3 py-3 text-right hover:border-[var(--green)]/50">
            <span className="block text-[11px] text-[var(--ink-mute)]">次の記事 ›</span>
            <span className="block text-sm font-bold text-[var(--ink)] leading-snug">{next.name}</span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-black text-[var(--ink)]">スコアブックの書き方ガイド</h2>
        <ol className="list-decimal pl-5 space-y-1 text-sm">
          {GUIDE_ARTICLES.map((a) => (
            <li key={a.id}>
              {a.id === id ? (
                <span className="text-[var(--ink-sub)]">{a.name}（このページ）</span>
              ) : (
                <Link href={a.path} className="text-[var(--green)] underline">
                  {a.name}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </section>
    </article>
  )
}

// 記事の節（目次のリンク先）
export function GuideSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-3 scroll-mt-20">
      <h2 className="text-lg font-black text-[var(--ink)] border-l-4 border-[var(--green)] pl-2.5">{title}</h2>
      <div className="space-y-3 text-[15px] text-[var(--ink)] leading-relaxed">{children}</div>
    </section>
  )
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="text-base font-bold text-[var(--ink)] pt-2">{children}</h3>
}

// 例や補足の囲み
export function Box({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl px-4 py-3 space-y-1.5 text-sm leading-relaxed">
      {title && <p className="font-bold text-[var(--ink)]">{title}</p>}
      <div className="text-[var(--ink-sub)] space-y-1.5">{children}</div>
    </div>
  )
}

// 確信が持てない記述の印。確認が済んだら消す（grep で「<Check」を探す）
export function Check() {
  return <span className="mx-0.5 text-xs font-bold text-red-600 bg-red-50 rounded px-1">【要確認】</span>
}

// 横にスクロールする表
export function GuideTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="min-w-full text-sm border-collapse">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className="text-left font-bold text-[var(--ink)] bg-[var(--surface)] border border-[var(--line)] px-2.5 py-2 whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`border border-[var(--line)] px-2.5 py-2 align-top text-[var(--ink)] ${j === 0 ? 'whitespace-nowrap font-bold' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
