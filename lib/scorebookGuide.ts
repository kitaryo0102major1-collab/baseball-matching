import type { StatToolId } from './statTools'
import { pageMetadata } from './seo'

// スコアブックの書き方ガイド（/guide/scorebook 以下）の記事の一覧。並び順が「前の記事・次の記事」の順
// GUIDE_DRAFT を true にすると noindex（下書きに戻すときは next-sitemap.config.js の exclude にも /guide を足す）
export const GUIDE_DRAFT = false

// 構造化データ（Article）の日付。公開するときと内容を直したときに更新する
export const GUIDE_PUBLISHED = '2026-12-07'
export const GUIDE_MODIFIED = '2026-12-07'

export type GuideArticleId = 'intro' | 'symbols' | 'earned-runs' | 'rbi-sacrifice' | 'score-recording'

export interface GuideArticleMeta {
  id: GuideArticleId
  path: string
  // パンくず・前後リンク・記事一覧に出す短い名前
  name: string
  h1: string
  // <title>（「| 草野球マッチ」まで含めて書く）
  title: string
  description: string
  // 記事の最初の説明
  lead: string
  tools: StatToolId[]
  // 書き方ガイドの続き物でない記事だけ指定する（OGP 画像・Article の日付）
  image?: string
  published?: string
  modified?: string
}

export const GUIDE_ARTICLES: GuideArticleMeta[] = [
  {
    id: 'intro',
    path: '/guide/scorebook',
    name: 'スコアブックの書き方入門',
    h1: 'スコアブックの書き方入門',
    title: 'スコアブックの書き方入門｜初心者がまず覚えること | 草野球マッチ',
    description:
      '野球のスコアブックの書き方を、草野球で初めて記録をつける人向けにやさしく解説。スコアブックの見方、1打席の書き方の流れ、初心者がまず覚えることを例つきで紹介します。',
    lead:
      '草野球で「今日スコアつけといて」と頼まれたときに、まず読んでほしいページです。スコアブックの見方と、1打席を書く流れ、最初に覚えることだけにしぼって説明します。',
    tools: ['batting-average', 'on-base'],
  },
  {
    id: 'symbols',
    path: '/guide/scorebook/symbols',
    name: '記号一覧',
    h1: 'スコアブックの記号一覧',
    title: 'スコアブックの記号一覧｜守備位置の番号・安打・アウト・四死球 | 草野球マッチ',
    description:
      'スコアブックで使う記号を表で一覧にしました。守備位置の番号、安打・アウト・四死球・犠打・犠飛・失策・野選・盗塁などの書き方と、新聞の打撃成績と同じ短い表記を紹介します。',
    lead:
      'スコアブックでよく使う記号を表にまとめました。手書きの記号は流派（書き方の方式）によって違うので、ここでは広く使われている略号と、新聞の打撃成績と同じ短い表記を並べています。',
    tools: ['batting-average', 'slugging'],
  },
  {
    id: 'earned-runs',
    path: '/guide/scorebook/earned-runs',
    name: '自責点の判定',
    h1: '自責点の判定と付け方',
    title: '自責点とは？失策・捕逸・投手交代のときの判定 | 草野球マッチ',
    description:
      '野球の自責点とは何かと、失策や捕逸が絡んだときの判定、投手交代のときに失点がどちらの投手に付くかを、草野球の具体的な例でやさしく解説します。',
    lead:
      '自責点は「投手の責任で取られた点」です。防御率の計算に使うので、失策や捕逸が絡んだ点をどう扱うかを知っておくと、投手の成績が正しくなります。',
    tools: ['era', 'whip'],
  },
  {
    id: 'rbi-sacrifice',
    path: '/guide/scorebook/rbi-sacrifice',
    name: '打点と犠打・犠飛の判定',
    h1: '打点と犠打・犠飛の判定',
    title: '打点が付く・付かない場面と犠打・犠飛・野選の違い | 草野球マッチ',
    description:
      '打点が付く場面と付かない場面（併殺・失策・暴投など）、犠打と野選の違い、犠飛の条件を、草野球でよくある具体的な例で解説します。',
    lead:
      '「今の点は打点？」「バントは犠打？野選？」と迷いやすい場面をまとめました。打点・犠打・犠飛は打率や出塁率の計算にも関わります。',
    tools: ['batting-average', 'on-base'],
  },
]

// スマホでのスコアの記録（/guide/score-recording）。書き方ガイドの続き物ではないので GUIDE_ARTICLES に入れない
// （前後の記事は出さず、パンくずはスコア機能の紹介ページの下）
export const SCORE_RECORDING_GUIDE: GuideArticleMeta = {
  id: 'score-recording',
  path: '/guide/score-recording',
  name: 'スマホでのスコアの記録方法',
  h1: '野球のスコアをスマホで記録する方法：紙との違いと始め方',
  title: '野球のスコアをスマホで記録する方法｜紙との違いと始め方 | 草野球マッチ',
  description:
    '野球のスコアをスマホで記録する方法を解説。スコアを記録するとわかること（打率・防御率など）、紙のスコアブックとスマホアプリの違い、無料・登録不要での記録の始め方と続けるコツを紹介します。',
  lead:
    '野球のスコアは、紙のスコアブックだけでなくスマホでも記録できます。スコアを記録すると何がわかるのか、紙とスマホアプリはどう違うのか、実際にどんな流れで記録するのかを順に説明します。',
  tools: ['batting-average', 'era'],
  image: '/og/scores',
  published: '2026-12-16',
  modified: '2026-12-16',
}

export function guideArticle(id: GuideArticleId): GuideArticleMeta {
  return [...GUIDE_ARTICLES, SCORE_RECORDING_GUIDE].find((a) => a.id === id)!
}

// 記事ページの metadata（下書きの間は noindex）
export function guideMetadata(id: GuideArticleId) {
  const a = guideArticle(id)
  return pageMetadata({ title: a.title, absoluteTitle: true, description: a.description, path: a.path, noindex: GUIDE_DRAFT, image: a.image ?? '/og/guide' })
}
