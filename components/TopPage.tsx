'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { todayJST } from '@/lib/dates'
import type { MatchPostWithTeam } from '@/lib/types'
import { POST_WITH_TEAM_SELECT } from '@/lib/postQueries'
import PostCard from '@/components/PostCard'
import { POPULAR_PREFECTURES } from '@/lib/prefectures'

const HOW_TO_STEPS = [
  {
    step: '1',
    title: '募集を探す',
    desc: '「グラウンドあり」「グラウンドなし」で絞り込んで、エリアや日程が合う対戦相手を見つけましょう。',
  },
  {
    step: '2',
    title: '連絡を取る',
    desc: '募集詳細ページに記載のメール・電話・SNSで直接チームに連絡してください。',
  },
  {
    step: '3',
    title: '試合を楽しむ',
    desc: '日程・場所などを相談して、練習試合を楽しみましょう！',
  },
]

const TEAM_BENEFITS = ['募集フォームの自動入力', '助っ人・メンバー募集', '閲覧数と「気になる」の確認', '複数人でチームを管理']

// このトップが画面に出ているか。ログイン中は app/page.tsx の CSS で隠れる（管理チームがないときは TeamHome が
// data-no-team を付けて出す）ので、<html> の印を見て、隠れている間は問い合わせをしない
function subscribeHomeMarks(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-auth', 'data-no-team'] })
  return () => observer.disconnect()
}

function isGuestTopShown() {
  const { auth, noTeam } = document.documentElement.dataset
  return auth !== 'in' || noTeam !== undefined
}

function TeamSignupGuide() {
  return (
    // ログイン中（管理チームがなく「チームを登録しましょう」カードが出ているときも）は出さない
    <section className="auth-guest-only mt-10 bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
      <h2 className="font-bold text-[var(--ink)] mb-3">チーム登録するとできること</h2>
      <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-2 mb-4">
        {TEAM_BENEFITS.map((b) => (
          <li key={b} className="flex items-center gap-2 text-sm text-[var(--ink-sub)]">
            <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden className="shrink-0 text-[var(--green)]">
              <path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {b}
          </li>
        ))}
      </ul>
      <Link
        href="/login"
        className="inline-block border border-[var(--green)] text-[var(--green)] text-sm font-bold px-5 py-2.5 rounded-xl hover:bg-[var(--green-bg)] transition-colors"
      >
        Googleでチーム登録（無料）
      </Link>
      <p className="text-xs text-[var(--ink-mute)] mt-2">ログインしなくても対戦相手の募集はできます</p>
    </section>
  )
}

function HowToAccordion() {
  const [open, setOpen] = useState(false)

  return (
    <div className="border border-[var(--line)] rounded-xl overflow-hidden bg-[var(--surface)]">
      <button
        onClick={() => setOpen(!open)}
        className="sm:hidden w-full flex items-center justify-between px-6 py-4 text-left font-semibold text-[var(--ink)] hover:bg-[var(--bg)] transition-colors"
      >
        <span>使い方を見る</span>
        <span
          className="text-[var(--green)] text-xl inline-block transition-transform duration-200"
          style={{ transform: open ? 'rotate(45deg)' : 'rotate(0deg)' }}
        >
          ＋
        </span>
      </button>
      <div className="hidden sm:block px-6 pt-5 font-semibold text-[var(--ink)]">使い方</div>
      <div
        className={`${open ? 'grid' : 'hidden'} sm:grid px-6 pb-6 grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[var(--line)] sm:border-t-0 sm:mt-1`}
      >
        {HOW_TO_STEPS.map((s) => (
          <div key={s.step} className="pt-5">
            <div className="w-9 h-9 rounded-full bg-[var(--green)] text-white font-bold flex items-center justify-center mb-3 text-sm">
              {s.step}
            </div>
            <p className="font-semibold text-[var(--ink)] mb-1">{s.title}</p>
            <p className="text-sm text-[var(--ink-sub)] leading-relaxed">{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TopPage() {
  const [prefectureCounts, setPrefectureCounts] = useState<Record<string, number>>({})
  const [recentPosts, setRecentPosts] = useState<MatchPostWithTeam[]>([])
  const shown = useSyncExternalStore(subscribeHomeMarks, isGuestTopShown, () => false)
  const loaded = useRef(false)

  useEffect(() => {
    if (!shown || loaded.current) return
    loaded.current = true
    const today = todayJST()

    async function loadCounts() {
      const { data } = await supabase
        .from('match_posts')
        .select('prefecture')
        .eq('post_type', 'match')
        .eq('status', '募集中')
        .gte('game_date', today)
        .in('prefecture', POPULAR_PREFECTURES)

      if (data) {
        const tally: Record<string, number> = {}
        for (const row of data) {
          if (row.prefecture) tally[row.prefecture] = (tally[row.prefecture] ?? 0) + 1
        }
        setPrefectureCounts(tally)
      }
    }

    async function loadRecent() {
      const { data } = await supabase
        .from('match_posts')
        .select(POST_WITH_TEAM_SELECT)
        .eq('post_type', 'match')
        .eq('status', '募集中')
        .gte('game_date', today)
        .order('created_at', { ascending: false })
        .limit(2)

      if (data) setRecentPosts(data as unknown as MatchPostWithTeam[])
    }

    loadCounts()
    loadRecent()
  }, [shown])

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 sm:py-16">
      <div className="lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-8 lg:items-start">
        {/* ヒーロー */}
        <section className="space-y-3">
          <div className="inline-block bg-[var(--green-bg)] text-[var(--green)] text-xs font-semibold px-4 py-1 rounded-full border border-[var(--green)]/20">
            登録なしで、すぐ使えます
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-[var(--ink)] leading-[1.25]">
            草野球の対戦相手を、
            <br />
            ここで見つける。
          </h1>
          <p className="text-[var(--ink-sub)] text-base sm:text-lg leading-[1.7]">
            エリア・レベルで絞って対戦相手を探す。
            <br />
            募集の投稿は1分でできます
          </p>
        </section>

        <div className="mt-8 lg:mt-0 space-y-4">
          {/* 募集を探すカード */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />
              <h2 className="font-bold text-[var(--ink)]">募集を探す</h2>
            </div>

            {POPULAR_PREFECTURES.some((p) => prefectureCounts[p]) && (
              <div className="flex flex-wrap gap-2 mb-4">
                {POPULAR_PREFECTURES.filter((p) => prefectureCounts[p]).map((p) => (
                  <Link
                    key={p}
                    href={`/posts?prefecture=${encodeURIComponent(p)}`}
                    className="text-sm px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--green)] transition-colors"
                  >
                    {p} <span className="text-[var(--ink-mute)]">{prefectureCounts[p]}</span>
                  </Link>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <Link
                href="/posts"
                className="text-center border-2 border-[var(--green)] text-[var(--green)] text-sm font-semibold py-2.5 rounded-xl hover:bg-[var(--green-bg)] transition-colors"
              >
                対戦相手
              </Link>
              <Link
                href="/posts?type=helper"
                className="text-center border-2 border-[var(--clay)] text-[var(--clay)] text-sm font-semibold py-2.5 rounded-xl hover:bg-[var(--bg)] transition-colors"
              >
                助っ人
              </Link>
              <Link
                href="/posts?type=member"
                className="text-center border-2 border-[#1177dd] text-[#1177dd] text-sm font-semibold py-2.5 rounded-xl hover:bg-[var(--bg)] transition-colors"
              >
                メンバー
              </Link>
            </div>
          </section>

          {/* 募集するカード */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--clay)]" />
              <h2 className="font-bold text-[var(--ink)]">募集する</h2>
            </div>

            <div className="space-y-3">
              <Link
                href="/posts/quick"
                className="block bg-[var(--green-bg)] border-2 border-[var(--green)] rounded-xl p-4"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-[var(--green)]">かんたん募集</p>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--green)] text-white">
                    おすすめ
                  </span>
                </div>
                <p className="text-sm text-[var(--ink-sub)] mt-1">チャットに答えるだけ・1分で終わります</p>
              </Link>

              <Link href="/posts/new" className="block px-1 py-1">
                <p className="font-semibold text-[var(--ink)]">くわしく募集</p>
                <p className="text-sm text-[var(--ink-sub)] mt-0.5">コメントや連絡先まで入力する・3ステップ</p>
              </Link>

              <div className="border-t border-[var(--line)] pt-3 space-y-2">
                <p className="text-[11px] font-bold text-[var(--ink-mute)]">登録チーム向け</p>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/posts/new/helper"
                    className="text-center border border-[var(--clay)] text-[var(--clay)] text-sm font-bold py-2.5 rounded-xl"
                  >
                    助っ人を募集
                  </Link>
                  <Link
                    href="/posts/new/member"
                    className="text-center border border-[#1177dd] text-[#1177dd] text-sm font-bold py-2.5 rounded-xl"
                  >
                    メンバーを募集
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* スコアをつけるカード（ゲストのスコア。登録不要） */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--ink-sub)]" />
              <h2 className="font-bold text-[var(--ink)]">スコアをつける（登録不要）</h2>
            </div>
            <p className="text-sm text-[var(--ink-sub)] mb-3">スマホで1打席ずつ記録して、スコアをリンクで共有できます</p>
            <Link
              href="/scores/new"
              className="block text-center bg-[var(--green)] text-white text-sm font-bold py-3 rounded-xl hover:opacity-90 transition-opacity"
            >
              スコアをつける
            </Link>
            <Link href="/scores" className="block text-center text-[13px] font-bold text-[var(--green)] mt-3 py-1">
              スコア機能について・記録した試合 →
            </Link>
          </section>
        </div>
      </div>

      {/* 直近の募集 */}
      {recentPosts.length > 0 && (
        <section className="mt-10">
          <h2 className="font-bold text-[var(--ink)] mb-3">直近の募集</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      )}

      {/* チーム登録の案内（募集の導線より目立たないよう、下の方に置く） */}
      <TeamSignupGuide />

      {/* 使い方アコーディオン */}
      <section className="mt-10">
        <HowToAccordion />
      </section>
    </div>
  )
}
