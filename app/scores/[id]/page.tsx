import Link from 'next/link'
import { notFound } from 'next/navigation'
import { pageMetadata } from '@/lib/seo'
import GuestScorePage from '@/components/GuestScorePage'

interface Props {
  params: Promise<{ id: string }>
}

// 個人名を含むため検索には出さない
export async function generateMetadata({ params }: Props) {
  const { id } = await params
  return pageMetadata({ title: 'スコア', path: `/scores/${id}`, noindex: true })
}

// ゲストの試合のスコアページ。誰でも見られ、編集用トークンがある端末だけ編集できる
export default async function GuestScoreViewPage({ params }: Props) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
      <h1 className="text-xl font-black text-[var(--ink)]">スコア</h1>
      <GuestScorePage gameId={id} />
      <section className="bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-2xl p-5 text-center space-y-3">
        <p className="text-sm font-bold text-[var(--ink)]">草野球マッチで無料でスコアをつけられます</p>
        <p className="text-xs text-[var(--ink-sub)]">登録なしで、スマホから1打席ずつ記録できます。</p>
        <Link href="/scores/new" className="block bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm">
          スコアをつける
        </Link>
      </section>
    </div>
  )
}
