import Image, { type StaticImageData } from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { guideMetadata } from '@/lib/scorebookGuide'
import GuideArticle, { Box, GuideSection, GuideTable, H3 } from '@/components/guide/GuideArticle'
import inputShot from '@/public/images/scores/input.jpg'
import sheetShot from '@/public/images/scores/scoresheet.jpg'
import statsShot from '@/public/images/scores/stats.jpg'

// 野球のスコアをスマホで記録する方法（静的ページ）。書き方ガイドの続き物ではなく、スコア機能の紹介ページの下の記事
export const metadata = guideMetadata('score-recording')

const toc = [
  { id: 'what', title: 'スコアを記録するとわかること' },
  { id: 'compare', title: '紙のスコアブックとスマホアプリの違い' },
  { id: 'flow', title: '草野球マッチでの記録の流れ' },
  { id: 'tips', title: '記録を続けるコツ' },
  { id: 'faq', title: 'よくある質問' },
]

// スコア機能の画面のスクショ（/scores と同じ画像）
function Shot({ src, alt, caption }: { src: StaticImageData; alt: string; caption: ReactNode }) {
  return (
    <figure className="space-y-2">
      <div className="mx-auto w-[64%] max-w-[240px] rounded-[22px] border-4 border-[var(--ink)] overflow-hidden bg-[var(--surface)] shadow-sm">
        <Image src={src} alt={alt} sizes="240px" className="w-full h-auto" />
      </div>
      <figcaption className="text-xs text-[var(--ink-sub)] text-center leading-relaxed">{caption}</figcaption>
    </figure>
  )
}

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'スコアブックの書き方を知らなくても記録できますか？',
    a: (
      <>
        できます。打席の結果をボタンで選ぶと、「右安」「遊ゴ」のような表記や走者の進塁、得点・打点が自動で付きます。紙の書き方も知っておきたい人は
        <Link href="/guide/scorebook" className="text-[var(--green)] underline">
          スコアブックの書き方入門
        </Link>
        をどうぞ。
      </>
    ),
  },
  {
    q: '記録を間違えたら直せますか？',
    a: '直せます。入力中なら直前の操作を取り消せます。あとから気づいたときは、スコアページの打撃の表で打席を押すと、その打席の修正・削除や、前への打席の挿入ができます。直したあとのアウトカウントや走者は自動で計算し直されます。',
  },
  {
    q: '電波がないグラウンドでも使えますか？',
    a: '使えます。入力した内容はまずスマホに保存され、電波が戻ると自動でサーバーに送られます。打席の入力画面を一度開いておけば、電波がない状態で開き直すこともできます。',
  },
  {
    q: '記録した試合はいつまで残りますか？',
    a: '登録しないで記録した試合は、チームに取り込まれないまま1年間更新がないと削除されます。ずっと残したい試合は、チーム登録（無料）してチームに取り込んでください。チームの試合は削除しない限り残ります。',
  },
  {
    q: '少年野球でも使えますか？',
    a: '使えます。予定イニングは試合ごとに1〜15回で決められ、打順は9人のほか全員打ち（10〜30人）にも対応しています。',
  },
]

export default function ScoreRecordingGuidePage() {
  return (
    <GuideArticle
      id="score-recording"
      toc={toc}
      scoreCtaTitle="野球のスコアを、スマホで無料で記録"
      scoreCta="草野球マッチのスコア機能は登録不要・無料です。試合を作れば、すぐに1打席ずつ記録を始められます。チーム登録すれば、打率・防御率などの通算成績も自動で計算します。"
    >
      <GuideSection id="what" title="スコアを記録するとわかること">
        <p>
          スコアは、試合で起きたことを<strong>1打席ずつ</strong>残した記録です。記録しておくと、試合の結果だけでなく、選手ひとりひとりの成績がわかります。
        </p>
        <GuideTable
          head={['わかること', '例']}
          rows={[
            ['打撃の成績', '打率・出塁率・長打率・OPS、安打・本塁打・打点・盗塁'],
            ['投手の成績', '防御率・WHIP、投球回・奪三振・四球・失点'],
            ['チームの成績', '勝敗・勝率、得点と失点、どの回に点が入ったか'],
            ['試合の流れ', 'だれのヒットで点が入ったか、どの投手が何点取られたか'],
          ]}
        />
        <p>代表的な成績の計算式は次のとおりです。</p>
        <Box title="打率と防御率の計算式">
          <p>
            <strong>打率</strong> ＝ 安打 ÷ 打数（打数は打席から四球・死球・犠打・犠飛などを除いた数）
          </p>
          <p>
            <strong>防御率</strong> ＝ 自責点 × 9 ÷ 投球回。7回制で試合をする草野球では「× 7」で計算することもあります。
          </p>
        </Box>
        <p>
          1人分の数字だけ計算したいときは、
          <Link href="/tools/batting-average" className="text-[var(--green)] underline">
            打率の計算ツール
          </Link>
          や
          <Link href="/tools/era" className="text-[var(--green)] underline">
            防御率の計算ツール
          </Link>
          が使えます。毎試合の記録から自動で計算するなら、スコアを記録しておくのがいちばん確実です。
        </p>
      </GuideSection>

      <GuideSection id="compare" title="紙のスコアブックとスマホアプリの違い">
        <p>野球のスコアは、昔ながらの紙のスコアブックでも、スマホのアプリでも記録できます。主な違いは次のとおりです。</p>
        <GuideTable
          head={['', '紙のスコアブック', 'スマホアプリ']}
          rows={[
            ['必要なもの', 'スコアブックと筆記用具', 'スマホ'],
            ['書き方', '記号や書き方の流派を覚える', 'ボタンで結果を選ぶ'],
            ['成績の集計', '試合後に手で数えて計算', '記録した時点で自動で計算'],
            ['保存', 'ノートを保管（なくす・濡れることも）', 'サーバーに保存'],
            ['共有', '写真を撮る・コピーする', 'リンクを送る'],
            ['2人で記録', '1冊なので1人ずつ', '別のスマホから同じ試合を入力'],
            ['電波', '関係ない', 'アプリによる（草野球マッチは電波がなくても入力できる）'],
            ['自由さ', '欄外にメモなど何でも書ける', '用意された項目の中で記録する'],
          ]}
        />
        <p>
          紙のよさは、どんなプレーでも自由に書けることと、電池の心配がないことです。スマホアプリのよさは、<strong>集計がいらない</strong>ことと、記録をなくさず、すぐ共有できることです。
        </p>
        <p>
          どちらか一方に決める必要はありません。紙のスコアブックをつけながら、成績を出すためにスマホでも記録する、という併用もできます。
        </p>
      </GuideSection>

      <GuideSection id="flow" title="草野球マッチでの記録の流れ">
        <p>
          草野球マッチの
          <Link href="/scores" className="text-[var(--green)] underline">
            スコア機能
          </Link>
          は、ブラウザで使う無料のアプリです。インストールや登録をしなくても、次の流れで記録できます。
        </p>

        <H3>1. 試合を作る</H3>
        <p>
          「スコアをつける」から、日付・対戦相手・先攻か後攻か・予定イニング・打順の人数を入れて試合を作ります。登録やログインはいりません。試合を作ると編集用リンクができるので、別のスマホで記録したいときはこのリンクを送ります。
        </p>

        <H3>2. 打順を入れる</H3>
        <p>
          選手の名前と守備位置を打順に並べます。この端末で前に使った名前は候補に出るので、2試合目からは入力が楽になります。代打・代走・守備交代・投手交代も、試合中にこの画面で記録できます。
        </p>

        <H3>3. 1打席ずつ記録する</H3>
        <p>
          打者ごとに「ヒット」「ゴロ」「三振」などの結果を選び、打球が飛んだ方向をグラウンドの図でタップして、「記録して次の打者へ」を押します。走者の進塁や打点は自動で予想されるので、違うときだけ直します。3アウトになると自動で攻守が交代します。
        </p>
        <Shot
          src={inputShot}
          alt="打席の入力画面。結果のボタンと打球方向のグラウンドの図"
          caption="打席の入力画面（名前・チーム名は架空のものです）"
        />
        <p>
          守備の回は、相手の得点を回ごとに入れるだけの「投手ごとの合計」と、相手の打者も1打席ずつ記録する「相手も1打席ずつ」から選べます。盗塁・暴投など打席の間のプレーは「走者のプレー」から記録します。
        </p>

        <H3>4. 試合が終わったら確定する</H3>
        <p>
          スコアボード・打撃・投手の成績をまとめたスコアページが自動でできあがります。内容を確かめて「確定」すると、勝ち投手・負け投手・セーブの候補が出るので、選んで保存します。スコアページはリンクでチームの人に共有できます。
        </p>
        <Shot src={sheetShot} alt="スコアページ。スコアボードと打撃の成績の表" caption="スコアページ（スコアボード・打撃・投手）" />

        <H3>5. チーム登録すると通算成績になる</H3>
        <p>
          Googleアカウントでチーム登録（無料）すると、選手名簿から打順を選べるようになり、確定した試合の打率・防御率などが<strong>通算成績</strong>として自動で集計されます。登録しないで記録した試合も、あとからチームに取り込めます。
        </p>
        <Shot src={statsShot} alt="チームの成績の画面。選手ごとの打率などの表" caption="チームの成績（チーム登録した場合）" />
      </GuideSection>

      <GuideSection id="tips" title="記録を続けるコツ">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>記録係を決めておく</strong>
            <br />
            「だれかがつけるだろう」だと続きません。試合ごとに記録係を決めるか、攻撃の回と守備の回で2人に分けると負担が減ります（編集用リンクを送れば2人で同じ試合を記録できます）。
          </li>
          <li>
            <strong>打順は試合前に入れておく</strong>
            <br />
            試合が始まると記録係も忙しくなります。オーダーが決まった時点で打順だけ入れておくと、1回から慌てずに済みます。
          </li>
          <li>
            <strong>まずは結果だけ確実に</strong>
            <br />
            打球方向や細かいプレーまで完璧に記録しなくても大丈夫です。ヒット・アウト・四死球が正しければ、打率や出塁率は計算できます。迷ったプレーは試合のあとで直せます。
          </li>
          <li>
            <strong>試合が終わったらその日のうちに確定する</strong>
            <br />
            記憶が新しいうちに見直して確定し、スコアページのリンクをチームに共有すると、記録を見るのが楽しみになり、次も続けやすくなります。
          </li>
          <li>
            <strong>スマホの電池に気をつける</strong>
            <br />
            ダブルヘッダーなど長い日は、モバイルバッテリーがあると安心です。画面を暗めにしておくのも効果があります。
          </li>
        </ul>
      </GuideSection>

      <GuideSection id="faq" title="よくある質問">
        <div className="space-y-4">
          {FAQ.map(({ q, a }) => (
            <div key={q} className="space-y-1">
              <h3 className="text-base font-bold text-[var(--ink)]">
                <span className="text-[var(--green)] mr-1.5">Q.</span>
                {q}
              </h3>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </GuideSection>
    </GuideArticle>
  )
}
