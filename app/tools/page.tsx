import Link from 'next/link'
import { pageMetadata, SITE_URL } from '@/lib/seo'
import { STAT_TOOL_PAGES, TOOLS_INDEX_DESCRIPTION, TOOLS_INDEX_TITLE } from '@/lib/statToolPages'
import Breadcrumbs, { breadcrumbJsonLd, type Crumb } from '@/components/Breadcrumbs'
import StatToolLinks from '@/components/StatToolLinks'

// 成績の計算ツールの一覧（静的ページ）
export const metadata = pageMetadata({
  title: TOOLS_INDEX_TITLE,
  absoluteTitle: true,
  description: TOOLS_INDEX_DESCRIPTION,
  path: '/tools',
  image: '/og/tools',
})

const crumbs: Crumb[] = [{ name: 'ホーム', path: '/' }, { name: '成績の計算ツール' }]
const url = `${SITE_URL}/tools`

const jsonLd = [
  breadcrumbJsonLd(crumbs, url, SITE_URL),
  {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: '野球の成績計算ツール',
    itemListElement: STAT_TOOL_PAGES.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: `${p.name}の計算ツール`,
      url: `${SITE_URL}/tools/${p.id}`,
    })),
  },
]

export default function ToolsPage() {
  return (
    <div className="max-w-md mx-auto px-4 py-6 space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\u003c') }} />

      <div className="space-y-3">
        <Breadcrumbs items={crumbs} />
        <h1 className="text-2xl font-black text-[var(--ink)]">野球の成績計算ツール</h1>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">
          打率・出塁率・長打率・OPS・防御率・WHIP を、数字を入れるだけでその場で計算できます。どれも無料・登録不要です。
        </p>
      </div>

      <ul className="space-y-2">
        {STAT_TOOL_PAGES.map((p) => (
          <li key={p.id}>
            <Link
              href={`/tools/${p.id}`}
              className="flex items-center justify-between gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-2xl px-4 py-3.5 hover:border-[var(--green)]/50 transition-colors"
            >
              <span className="min-w-0">
                <span className="block text-base font-bold text-[var(--ink)]">
                  {p.name}の計算{p.id === 'era' && <span className="ml-1.5 text-xs font-normal text-[var(--ink-sub)]">7回／9回</span>}
                </span>
                <span className="block text-xs text-[var(--ink-sub)] mt-0.5 leading-snug">{p.summary}</span>
              </span>
              <span className="shrink-0 text-[var(--green)]" aria-hidden>
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <StatToolLinks />
    </div>
  )
}
