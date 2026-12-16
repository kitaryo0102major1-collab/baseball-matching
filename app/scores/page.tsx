import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import { pageMetadata, SITE_URL } from '@/lib/seo'
import {
  SCORES_APP_NAME,
  SCORES_COMPARISON,
  SCORES_FAQ,
  SCORES_INTRO_DESCRIPTION,
  SCORES_INTRO_TITLE,
  SCORES_PAPER_VS_PHONE,
} from '@/lib/scoresIntro'
import { SCORE_RECORDING_GUIDE } from '@/lib/scorebookGuide'
import GuestGamesList from '@/components/GuestGamesList'
import inputShot from '@/public/images/scores/input.jpg'
import sheetShot from '@/public/images/scores/scoresheet.jpg'
import statsShot from '@/public/images/scores/stats.jpg'

// スコア機能の紹介ページ。事前に作る静的ページで、クライアントで読み込むのは「この端末で記録した試合」の一覧だけ
export const metadata = pageMetadata({
  title: `${SCORES_INTRO_TITLE}｜草野球マッチ`,
  absoluteTitle: true,
  description: SCORES_INTRO_DESCRIPTION,
  path: '/scores',
  image: '/og/scores',
})

const SHOTS: { src: StaticImageData; title: string; text: string }[] = [
  { src: inputShot, title: '打席の入力', text: '結果と打球方向をタップするだけ。走者の進塁や打点も自動で予想します' },
  { src: sheetShot, title: 'スコアページ', text: 'スコアボード・打撃・投手の成績を自動で作成。リンクで共有できます' },
  { src: statsShot, title: '成績（チーム登録）', text: '確定した試合から打率・防御率などの通算成績を自動で集計します' },
]

const STEPS = [
  { title: '試合を作る', text: '日付と対戦相手、先攻・後攻を入れるだけ。登録やログインはいりません。' },
  { title: '打順を入れる', text: '選手の名前と守備位置を打順に並べます。代打・代走・投手交代も試合中に記録できます。' },
  { title: '1打席ずつ記録', text: '「ヒット」「ゴロ」「三振」などのボタンを押して記録。スコアと成績は自動で計算されます。' },
]

const jsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SCORES_APP_NAME,
    url: `${SITE_URL}/scores`,
    description: SCORES_INTRO_DESCRIPTION,
    applicationCategory: 'SportsApplication',
    operatingSystem: 'Any',
    browserRequirements: 'JavaScript を有効にした最新の Chrome・Safari・Edge・Firefox（iPhone・Android のブラウザに対応）',
    inLanguage: 'ja',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
    featureList: [
      '登録不要・無料で野球のスコアをスマホから記録',
      '1打席ずつボタンで入力',
      'スコアボード・打撃成績・投手成績を自動作成',
      '電波がない球場でも入力を継続',
      'チーム登録で打率・防御率などの通算成績を自動計算',
    ],
    image: `${SITE_URL}/og/scores`,
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: SCORES_FAQ.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  },
]

function StartButton({ className = '' }: { className?: string }) {
  return (
    <Link
      href="/scores/new"
      className={`block text-center bg-[var(--green)] text-white font-bold py-3.5 rounded-xl text-base hover:opacity-90 transition-opacity ${className}`}
    >
      スコアをつける
    </Link>
  )
}

export default function ScoresPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      {/* 1. 見出し */}
      <section className="max-w-md mx-auto text-center space-y-4">
        <p className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-[var(--green-bg)] text-[var(--green)] border border-[var(--green)]/20">
          無料・登録不要のスコアブック
        </p>
        <h1 className="text-[26px] sm:text-3xl font-black leading-snug text-[var(--ink)]">
          野球のスコアを、
          <br />
          スマホで無料で記録
        </h1>
        <p className="text-sm text-[var(--ink-sub)] leading-relaxed text-left sm:text-center">
          登録不要。1打席ずつボタンで入力するだけで、打率や防御率まで自動で計算します
        </p>
        <StartButton />
      </section>

      {/* 2. この端末で記録した試合（あるときだけ） */}
      <div className="max-w-md mx-auto empty:hidden">
        <GuestGamesList listOnly />
      </div>

      {/* 3. 画面のイメージ */}
      <section className="space-y-4">
        <h2 className="text-lg font-black text-[var(--ink)] text-center">画面のイメージ</h2>
        <ul className="flex sm:grid sm:grid-cols-3 gap-4 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 pb-2 sm:mx-0 sm:px-0 sm:overflow-visible">
          {SHOTS.map((s) => (
            <li key={s.title} className="snap-center shrink-0 w-[68%] sm:w-auto space-y-2">
              <div className="rounded-[22px] border-4 border-[var(--ink)] overflow-hidden bg-[var(--surface)] shadow-sm">
                <Image
                  src={s.src}
                  alt={`${s.title}の画面`}
                  sizes="(min-width: 640px) 240px, 68vw"
                  className="w-full h-auto"
                />
              </div>
              <h3 className="text-sm font-bold text-[var(--ink)]">{s.title}</h3>
              <p className="text-xs text-[var(--ink-sub)] leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-[var(--ink-mute)] text-center">画面の名前・チーム名は架空のものです</p>
      </section>

      {/* 3.5 紙のスコアブックとの違い */}
      <section className="max-w-md mx-auto space-y-4">
        <h2 className="text-lg font-black text-[var(--ink)] text-center">野球のスコア記録が、紙からスマホへ</h2>
        <ul className="grid grid-cols-2 gap-2">
          {SCORES_PAPER_VS_PHONE.map((p) => (
            <li key={p.title} className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-3.5 space-y-1">
              <h3 className="text-sm font-bold text-[var(--green)]">{p.title}</h3>
              <p className="text-xs text-[var(--ink-sub)] leading-relaxed">{p.text}</p>
            </li>
          ))}
        </ul>
        <Link href={SCORE_RECORDING_GUIDE.path} className="block text-center text-sm text-[var(--green)] font-bold underline">
          紙との違いと始め方をくわしく読む
        </Link>
      </section>

      {/* 4. 使い方3ステップ */}
      <section className="max-w-md mx-auto space-y-4">
        <h2 className="text-lg font-black text-[var(--ink)] text-center">使い方は3ステップ</h2>
        <ol className="space-y-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4">
              <span className="shrink-0 w-8 h-8 rounded-full bg-[var(--green)] text-white text-sm font-black flex items-center justify-center">
                {i + 1}
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--ink)]">{s.title}</h3>
                <p className="text-sm text-[var(--ink-sub)] leading-relaxed mt-0.5">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 5. できること */}
      <section className="max-w-md mx-auto space-y-4">
        <h2 className="text-lg font-black text-[var(--ink)] text-center">できること</h2>
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[var(--bg)] text-xs text-[var(--ink-sub)]">
                <th className="text-left font-normal px-3 py-2.5"></th>
                <th className="font-bold px-2 py-2.5 w-[26%]">登録なし</th>
                <th className="font-bold px-2 py-2.5 w-[26%] text-[var(--green)]">チーム登録</th>
              </tr>
            </thead>
            <tbody>
              {SCORES_COMPARISON.map((r) => (
                <tr key={r.feature} className="border-t border-[var(--line)]">
                  <th scope="row" className="text-left font-normal text-[13px] text-[var(--ink)] px-3 py-3 leading-snug">
                    {r.feature}
                  </th>
                  <td className="text-center text-[13px] text-[var(--ink-sub)] px-2 py-3 leading-snug">{r.guest}</td>
                  <td className="text-center text-[13px] font-bold text-[var(--green)] px-2 py-3 leading-snug">{r.team}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bg-[var(--green-bg)] border border-[var(--green)]/20 rounded-2xl p-4 space-y-3">
          <p className="text-sm text-[var(--ink)] leading-relaxed">
            登録なしで記録した試合も、あとからチームに取り込んで通算成績に入れられます。
          </p>
          <Link
            href="/login"
            className="block text-center bg-[var(--surface)] border border-[var(--green)]/40 text-[var(--green)] font-bold py-3 rounded-xl text-sm"
          >
            Googleでチーム登録（無料）
          </Link>
        </div>
      </section>

      {/* 6. よくある質問 */}
      <section className="max-w-md mx-auto space-y-4">
        <h2 className="text-lg font-black text-[var(--ink)] text-center">よくある質問</h2>
        <div className="space-y-2">
          {SCORES_FAQ.map(({ q, a }) => (
            <details key={q} className="group bg-[var(--surface)] border border-[var(--line)] rounded-2xl">
              <summary className="flex items-start justify-between gap-3 cursor-pointer list-none px-4 py-3.5 text-sm font-bold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="text-[var(--green)] mr-1.5">Q.</span>
                  {q}
                </span>
                <span className="shrink-0 text-[var(--ink-mute)] transition-transform group-open:rotate-45" aria-hidden>
                  ＋
                </span>
              </summary>
              <p className="px-4 pb-4 text-sm text-[var(--ink-sub)] leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 成績の計算ツールとスコアブックの書き方ガイドへ */}
      <section className="max-w-md mx-auto space-y-2">
        <Link
          href="/tools"
          className="flex items-center justify-between gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-2xl px-4 py-3.5 hover:border-[var(--green)]/50 transition-colors"
        >
          <span className="min-w-0">
            <span className="block text-sm font-bold text-[var(--ink)]">1人分の成績だけ計算したいときは</span>
            <span className="block text-xs text-[var(--ink-sub)] mt-0.5">打率・出塁率・OPS・防御率（7回/9回）・WHIP の計算ツール</span>
          </span>
          <span className="shrink-0 text-[var(--green)]" aria-hidden>
            ›
          </span>
        </Link>
        <Link
          href="/guide/scorebook"
          className="flex items-center justify-between gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-2xl px-4 py-3.5 hover:border-[var(--green)]/50 transition-colors"
        >
          <span className="min-w-0">
            <span className="block text-sm font-bold text-[var(--ink)]">紙のスコアブックの書き方を知りたいときは</span>
            <span className="block text-xs text-[var(--ink-sub)] mt-0.5">記号一覧・自責点・打点と犠打犠飛の判定をやさしく解説</span>
          </span>
          <span className="shrink-0 text-[var(--green)]" aria-hidden>
            ›
          </span>
        </Link>
      </section>

      {/* 7. 最後にもう一度 */}
      <section className="max-w-md mx-auto text-center space-y-3 pb-4">
        <p className="text-base font-bold text-[var(--ink)]">次の試合は、スマホでスコアをつけよう</p>
        <StartButton />
        <p className="text-xs text-[var(--ink-mute)]">登録不要・無料</p>
      </section>
    </div>
  )
}
