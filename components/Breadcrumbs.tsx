import Link from 'next/link'

export interface Crumb {
  name: string
  // 最後（今のページ）は省略
  path?: string
}

// パンくずリスト（構造化データの BreadcrumbList と同じ並び）
export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="パンくずリスト" className="text-xs text-[var(--ink-mute)]">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((c, i) => (
          <li key={c.name} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>›</span>}
            {c.path ? (
              <Link href={c.path} className="hover:text-[var(--green)] underline">
                {c.name}
              </Link>
            ) : (
              <span aria-current="page" className="text-[var(--ink-sub)]">
                {c.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function breadcrumbJsonLd(items: Crumb[], currentUrl: string, siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.path ? `${siteUrl}${c.path}` : currentUrl,
    })),
  }
}
