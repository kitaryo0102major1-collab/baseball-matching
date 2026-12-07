import { notFound } from 'next/navigation'
import { pageMetadata, SITE_URL } from '@/lib/seo'
import { computeTool, isStatToolId, STAT_TOOL_IDS, TOOL_EXAMPLES, TOOL_FIELDS, type ToolResult } from '@/lib/statTools'
import { statToolPage } from '@/lib/statToolPages'
import Breadcrumbs, { breadcrumbJsonLd, type Crumb } from '@/components/Breadcrumbs'
import StatCalculator from '@/components/StatCalculator'
import StatToolLinks from '@/components/StatToolLinks'

// 成績の計算ツール（/tools/batting-average など）。事前に作る静的ページで、ブラウザで動くのは計算部分（StatCalculator）だけ
export const dynamicParams = false

export function generateStaticParams() {
  return STAT_TOOL_IDS.map((tool) => ({ tool }))
}

interface Props {
  params: Promise<{ tool: string }>
}

export async function generateMetadata({ params }: Props) {
  const { tool } = await params
  if (!isStatToolId(tool)) return {}
  const page = statToolPage(tool)
  return pageMetadata({ title: page.title, absoluteTitle: true, description: page.description, path: `/tools/${tool}`, image: '/og/tools' })
}

export default async function StatToolPage({ params }: Props) {
  const { tool } = await params
  if (!isStatToolId(tool)) notFound()
  const page = statToolPage(tool)
  const url = `${SITE_URL}/tools/${tool}`
  const crumbs: Crumb[] = [{ name: 'ホーム', path: '/' }, { name: '成績の計算ツール', path: '/tools' }, { name: `${page.name}の計算` }]
  const inputs = TOOL_FIELDS[tool].map((f) => f.label.replace(/^うち/, ''))

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: `${page.name}の計算ツール`,
      url,
      description: page.description,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      inLanguage: 'ja',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
      featureList: [`${inputs.join('・')}を入れるとその場で${page.name}を計算`, ...(tool === 'era' ? ['7回換算・9回換算の切り替え'] : [])],
      image: `${SITE_URL}/og/tools`,
      isPartOf: { '@type': 'WebSite', name: '草野球マッチ', url: SITE_URL },
    },
    breadcrumbJsonLd(crumbs, url, SITE_URL),
  ]

  // 計算例の結果（ツールと同じ計算で出す）
  const exampleResults =
    tool === 'era'
      ? [7, 9].map((n) => `${n}回換算 ${resultText(computeTool(tool, TOOL_EXAMPLES[tool], n as 7 | 9))}`)
      : [resultText(computeTool(tool, TOOL_EXAMPLES[tool]))]

  return (
    <div className="max-w-md mx-auto px-4 py-6 space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\u003c') }} />

      <div className="space-y-3">
        <Breadcrumbs items={crumbs} />
        <h1 className="text-2xl font-black text-[var(--ink)]">{page.h1}</h1>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed">{page.lead}</p>
      </div>

      <StatCalculator id={tool} name={page.name} />

      <section className="space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">{page.name}の計算式</h2>
        <p className="bg-[var(--surface)] border border-[var(--line)] rounded-xl px-4 py-3 text-[15px] font-bold text-[var(--ink)] leading-relaxed">
          {page.formula}
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--ink-sub)] leading-relaxed">
          {page.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">計算例</h2>
        <p className="text-sm text-[var(--ink)] leading-relaxed">{page.example}</p>
        <p className="text-xs text-[var(--ink-mute)]">
          上のツールで「計算例を入れる」を押すと、同じ数で計算できます（結果: {exampleResults.join('、')}）。
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-black text-[var(--ink)]">よくある疑問</h2>
        <div className="space-y-4">
          {page.faqs.map(({ q, a }) => (
            <div key={q} className="space-y-1">
              <h3 className="text-sm font-bold text-[var(--ink)]">
                <span className="text-[var(--green)] mr-1.5">Q.</span>
                {q}
              </h3>
              <p className="text-sm text-[var(--ink-sub)] leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
      </section>

      <StatToolLinks current={tool} />
    </div>
  )
}

function resultText(r: ToolResult) {
  return r.kind === 'ok' ? r.text : '-'
}
