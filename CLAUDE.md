@AGENTS.md

# 草野球マッチ サイト構成メモ

Next.js 16（App Router）/ Supabase / Tailwind / TypeScript。main に push すると Vercel に自動デプロイされる。構成を変えたらここも更新する。

テストは `npm test`（vitest。スコアの計算 `lib/scoring/*.test.ts`、成績 `lib/stats.test.ts`、選手の個人ページ `lib/playerStats.test.ts`、計算ツール `lib/statTools.test.ts`）。

## 主要なページ

`app/` の page はすべて Server Component。画面の操作部分は `components/` の Client Component に置く。`'use client'` のページからは metadata を export できないため、この形を崩さない。

| パス | 内容 | 主なコンポーネント |
|---|---|---|
| `/` | トップ。未ログインは通常のトップ、ログイン中は選択中チームの「チームホーム」（管理チームがなければ登録を促すカード＋通常のトップ）。通常のトップには「スコアをつける（登録不要）」のカード（紹介ページ /scores へのリンク付き）、チームホームには「最近の試合」（直近3試合）と「試合を記録する」「成績を見る」 | `TopPage`、`TeamHome` |
| `/posts` | 募集一覧。`?type=helper\|member` でタブ切替（なしは対戦相手） | `PostsPage`、`TeamTypePosts` |
| `/posts/[id]` | 募集詳細・連絡先・公開チャット。決定済みの対戦募集には「この試合のスコアをつける」（/scores へ） | `PostApplyCta`、`ChatArea` |
| `/posts/[id]/edit` | 募集の編集 | `PostForm`、`TeamPostForm` |
| `/posts/new`、`/posts/quick` | 対戦相手の募集（くわしく／かんたん。登録不要） | `PostForm`、`QuickPostPage` |
| `/posts/new/helper`、`/posts/new/member` | 助っ人・メンバーの募集（登録チームのみ） | `TeamPostGate`、`TeamPostForm` |
| `/teams`、`/teams/[id]` | チーム一覧・公開プロフィール（下部に /scores へのカード）。成績を公開しているチームは「成績」欄（今年度の勝敗・勝率、最近の試合3件、首位打者・最多本塁打・最優秀防御率の1位、公開ページへのリンク）と構造化データ SportsTeam | `TeamFilters`、`TeamStatsSummary` |
| `/teams/[id]/games`、`/teams/[id]/games/[gameId]`、`/teams/[id]/stats`、`/teams/[id]/players/[playerId]` | 成績を公開しているチーム（`stats_public`）の公開ページ。試合一覧（年度ごと `?year=`、確定した試合だけ）・スコアページ（閲覧だけ）・成績（`TeamStatsView` を `publicView` で）・選手の個人ページ。非公開・ほかのチーム・入力中の試合は404。匿名クライアントで読み、選手は `player_profiles`（本名なし）、出場の行の `guest_name` も外す。index（固有のタイトル・説明文・canonical）。パンくずと構造化データ（`lib/publicTeamJsonLd.ts`。試合は SportsEvent（先攻＝awayTeam、後攻＝homeTeam）と BreadcrumbList、ほかは BreadcrumbList）。OGP 画像は `/og/teams/[id]`（試合一覧・選手ページ共通）・`/og/teams/[id]/stats`・`/og/teams/[id]/games/[gameId]`（スコアボード）で、公開ページと同じ条件で読めなければ 404。キャッシュしない（非公開にするとすぐ 404）。URL の `?v=` は内容が変わったら変える（試合は updated_at、成績は日付、共通はチームの updated_at） | `PublicTeamHeader`、`PublicGameRow`、`PublicScoreSheet`、`TeamStatsView`、`PlayerStatsView` |
| `/mypage` | 自チームの募集管理 | `MyTeamPosts`、`MemberRenewCard` |
| `/mypage/team`、`/mypage/team/new`、`/mypage/team/members` | チームの編集・作成・管理者と招待。基本情報に「チームの区分」（`team_category`。一般／学童（小学生）／中学／その他。学童・中学を選ぶと一般公開と保護者向けリンクの案内（準備中）を出す。学童を選んだとき、球数の上限が全部空なら `PITCH_LIMIT_PRESETS` の初期値と警告10球前を入れる。新規登録でもそのまま保存）。編集のときだけ「成績の設定」（`#stats-settings`。1試合のイニング数・規定打席と規定投球回の倍率・年度の開始月・「球数の上限」（1日・1週間・低学年の1日・1週間・警告の余裕。空欄は null で警告なし）・「成績を公開する」（`stats_public`。オンにするとき確認ダイアログで、表示名が本名と同じ選手の数を出す）。teams の列にそのまま保存） | `TeamForm`、`MembersManager` |
| `/mypage/games`、`/mypage/games/new` | チームの試合。年度ごとの一覧（`?year=`、年度の開始月はチーム設定）・作成 | `TeamGameCreate`、`GameInfoForm` |
| `/mypage/games/[id]` | チームの試合のスコアページ（下の「スコアページ」）と、試合情報の編集・削除 | `TeamScoreSheet`、`ScoreSheet`（共通）、`TeamGameManager` |
| `/mypage/games/import` | この端末のゲストの試合を選択中のチームに取り込む（試合を選ぶ → 打順の名前を名簿に対応づける → 取り込み → 結果）。下の「ゲストの試合の取り込み」 | `GuestGameImporter` |
| `/scores/[id]` | ゲストの試合のスコアページ。誰でも見られる（noindex）。編集用トークンがある端末だけ編集・確定でき、ない人には編集のボタンを出さない。下部に「スコアをつける」。チームに取り込まれた試合は、成績公開なら今までどおり表示、非公開なら「この試合はチームに取り込まれました」だけ | `GuestScorePage`、`ScoreSheet` |
| `/mypage/games/[id]/input`、`/scores/[id]/input` | 打席の入力。攻撃と守備（「投手ごとの合計」は相手の回の得点、「相手も1打席ずつ」は攻撃と同じ流れ）、打席の間のプレー、直前の操作の取り消し、3アウトでの攻守交代、投手成績（シート）、試合終了（予定の回・サヨナラ・最終回の裏不要・時間切れ・コールド）と延長、「お疲れさまでした」画面。電波がなくても入力を続けられる（下の「試合の記録の端末保存と送信」） | `ScoreInput`（共通）、`TeamScoreInput`、`GuestScoreInput`、`PitchingSheet`、`GameOverPanel` |
| `/mypage/games/[id]/lineup`、`/scores/[id]/lineup` | 打順と交代（スタメン・交代の記録と取り消し・相手の打順）。打席入力はまだない | `LineupEditor`（共通）、`TeamLineup`、`GuestLineup` |
| `/scores` | スコア機能の紹介ページ（静的・index）。見出しと「スコアをつける」→ この端末で記録した試合（あるときだけ。`GuestGamesList listOnly`）→ 画面のイメージ（`public/images/scores/` のスクショ。架空のデータで実際の部品を表示して撮ったもの）→ 紙のスコアブックとの違い（/guide/score-recording へのリンク）→ 3ステップ → できること（ゲストとチーム登録の比較）→ よくある質問 → もう一度ボタン。文言とよくある質問は `lib/scoresIntro.ts` で、構造化データ（WebApplication と FAQPage）も同じものから作る。OGP 画像は `/og/scores`（`app/og/scores/route.tsx`、ビルド時に作る）。フッターからもリンク | `GuestGamesList` |
| `/scores/new`、`/scores/[id]/edit` | ゲストの試合の作成・試合情報の編集と削除。編集用リンクは `/scores/[id]/edit#token`。この端末で記録した試合があれば、作成画面の上に「チーム登録すると、2試合分の通算成績が見られます」（閉じたら `hide_second_game_team_promo`） | `GuestGameCreate`、`GuestSecondGamePromo`、`GuestGameEditor`、`GuestEditLink` |
| `/mypage/stats` | チームの基本成績（打撃・投手・チーム）。確定した試合だけ。年度（開始月はチーム設定）／通算、全試合／練習試合／公式戦／大会名で絞り込み、列を押して並び替え。助っ人は「助っ人も含める」で表示。打撃・投手の表は「基本／詳しく」（詳しく＝出塁率・長打率・OPS・得点圏・対右・対左、WHIP・奪三振率・与四球率）。規定打席・規定投球回（確定した試合数×チーム設定の倍率）を表の上に出し、「規定以上だけ」で絞る。オフのときは率の列で並び替えると規定未満の選手を下に回す。「ランキング」タブは部門ごとの上位3位（同じ値は同順位、1位は大きく、選手名は個人ページへ）。率の部門は規定以上だけ、助っ人は除く。入口はマイページとチームホームの「成績」 | `TeamStatsView`、`TeamStatsRanking` |
| `/mypage/stats/players/[id]` | 選手の個人ページ（選択中のチームの選手だけ。ほかは404）。上部に表示名・背番号・投打・守備位置・助っ人／退団の印（本名は小さく）、年度（開始月はチーム設定）／通算の切替。打撃・投手のカード（記録があるほうだけ。主な数字＋成績の画面と同じ列の全項目、得点圏・対右・対左）、年度別の成績（通算の行つき）、確定した試合ごとの記録（新しい順。打席の表記はスコアページと同じ、投手成績。押すとスコアページ）、打球方向の分布図（座標を記録した打席だけ。安打=緑・アウト=灰・失策出塁=クレイ、全打球／安打だけ／ゴロ／フライ・ライナー、左・中・右の割合）。入口は成績の表と選手名簿の選手名（名簿の編集は右の「編集」） | `PlayerStatsView` |
| `/mypage/players` | 選手名簿（追加・編集・退団・削除、在籍／助っ人／退団の絞り込み）。選択中のチームの名簿を出す。区分が学童・中学のチーム（`isYouthCategory()`）だけ学年（`players.grade`、小1〜中3。`GRADES`・`gradeLabel()`）を選べて一覧にも出し、表示名の説明に本名を避ける案内を足す（ほかの区分では学年を送らず今の値を残す） | `PlayersManager` |
| `/tools` | 成績の計算ツールの一覧（静的・index）。構造化データは BreadcrumbList と ItemList。OGP 画像は `/og/tools`（全ツール共通、`app/og/tools/route.tsx`）。フッターと /scores からリンク | `StatToolLinks` |
| `/tools/[tool]` | 計算ツール（`batting-average`・`on-base`・`slugging`・`ops`・`era`・`whip`。`generateStaticParams` で静的に作り、ほかは404）。入力するとその場で計算（`StatCalculator` だけがクライアント）、計算式・計算例・よくある疑問（本文のみ、FAQPage は付けない）、ほかのツール・スコアブックの書き方ガイド・/scores への案内。構造化データは WebApplication と BreadcrumbList。文言は `lib/statToolPages.ts` | `StatCalculator`、`StatToolLinks`、`Breadcrumbs` |
| `/guide/scorebook`、`/guide/scorebook/symbols`・`earned-runs`・`rbi-sacrifice` | スコアブックの書き方ガイド（入門・記号一覧・自責点・打点と犠打犠飛）。静的ページ・index（`lib/scorebookGuide.ts` の `GUIDE_DRAFT` を true にすると noindex）。OGP 画像は `/og/guide`（4記事共通、`app/og/guide/route.tsx`）。フッター・/scores・/tools（`StatToolLinks` が入門とそのツールに関係する記事）からリンク。記事の枠 `GuideArticle`（目次・スコア機能の案内・関連する計算ツール・前後の記事・構造化データ Article と BreadcrumbList）、図は `GuideDiagrams`。本文の【要確認】は `<Check />`（確認が済んだら消す） | `components/guide/*` |
| `/guide/score-recording` | 野球のスコアをスマホで記録する方法（紙との違いと始め方）。静的ページ・index。書き方ガイドの続き物ではないので `GUIDE_ARTICLES` に入れず `SCORE_RECORDING_GUIDE`（`lib/scorebookGuide.ts`。日付・OGP 画像 `/og/scores` は記事ごと）。枠は `GuideArticle`（前後の記事なし、パンくずはホーム › スコア機能）。/scores のスクショを使う。/scores・書き方ガイドの各記事・/tools（`StatToolLinks`）・フッターからリンク | `GuideArticle` |
| `/invite/[token]` | チーム招待の受諾 | `AcceptInviteButton` |
| `/login`、`/auth/callback` | Google ログイン | `GoogleLoginButton` |
| `/privacy` | プライバシーポリシー | |

共通レイアウトは `app/layout.tsx`（`Header`、`BottomTabBar`）。ページはサーバーで Cookie を読まずに配信しているので、ログイン状態で見た目を出し分けるときは、`<body>` 先頭のスクリプトが表示前に付ける `<html data-auth="in|out">` と、`globals.css` の `.auth-member-only` / `.auth-guest-only` を使う（下部タブは未ログインが「ホーム／募集一覧／チーム／ログイン」、ログイン中が「ホーム／募集一覧／スコア（/mypage/games）／マイページ」でこの方式。ヘッダーの「スコア」も未ログインは /scores（スマホでも表示）、ログイン中は /mypage/games（PC のみ）。スコアのページかは `lib/scoreNav.ts`。下部タブは試合一覧・試合の画面・成績・選手名簿にも出すが、打席入力と打順の画面には出さない（下に固定のボタンがあるため）。ログイン中のチーム一覧へはヘッダーの「チームを探す」（スマホはアカウントメニュー）とチームホームから。表示後の変化は `BottomTabBar` が `onAuthStateChange` で追従）。トップページも同じ方式で、`.home-member`（`TeamHome`）と `.home-guest`（`TopPage`）を出し分ける。管理チームがないときは `TeamHome` が `<html data-no-team>` を付けて `TopPage` も見せる。middleware は `proxy.ts` で、`sb-` Cookie がある訪問者のセッションだけ更新する。

## lib の共通処理

- `dates.ts`: `todayJST()`、`jstMonthDay()`
- `postRules.ts`: 掲載ルールと一覧の共通処理
  - `memberVisibility()`: メンバー募集は `renewed_at` から60日で一覧から外れ、365日超で終了扱い
  - `memberListingCutoff()`、`openPostsOrFilter()`、`postListPath()`
  - `syncListUrl()`: 一覧の絞り込みを URL に反映する。`router.replace` を使うと `/posts` が無限ループするので必ずこれを使う
  - `cityOrUnsetFilter()`: 一覧の市区町村の絞り込み。市区町村が未設定の同じ都道府県の募集も取得し、`CityGroupedPosts` で見出しを付けて分けて出す
  - `postPlaceLabel()`: 場所の表示「都道府県 市区町村 ・ 移動範囲」（市区町村がなければ都道府県だけ）。PostCard と募集詳細で使う
- `postPermissions.ts`: `getPostPermissions()`、`isTeamManager()`（サーバー専用）
- `postQueries.ts`: 募集の取得
  - `POST_COLUMNS`: 連絡先を除いた列リスト。`match_posts` を読むときは必ずこれを使う（`select('*')` は権限エラーになる）
  - `POST_WITH_TEAM_SELECT`: `POST_COLUMNS` ＋チーム公開情報
  - `getPostContacts()`: RPC `get_post_contacts` で連絡先を取得する。ログイン状態を持つクライアントを渡す
- `myTeam.ts`: `getMyTeams()`、`requireMyTeams()`（サーバー専用。未ログインは `/login` へ）
- `useMyTeams.ts`: 自チーム取得の Client 用フック
- `selectedTeam.ts`: 選択中チームとログイン後の戻り先の Cookie、`isSafeNextPath()`。`setSelectedTeamCookie()` は `SELECTED_TEAM_EVENT` も出す（チームホームが切替に追従する）
- `lastSeen.ts`: マイページを最後に開いた時刻（チームごと、localStorage）と新着メッセージの判定 `newChatTimes()`。書き込むのはマイページだけ
- `likes.ts`: 「気になる」の数と押した状態のクライアント側ストア。`LikeButton` が使い、同じタイミングで表示されたボタンの分を `get_post_like_counts` 1回（200件ごと）でまとめて取得する。押したときは見た目をすぐ変え、失敗したら戻す
- `postRules.ts` の `isPostOpen()`: 受付中か（気になるを押せるか）の判定
- `visitor.ts`: 端末ごとのランダムID（localStorage の `visitor_id`）。`getVisitorId()` は読むだけ、`getOrCreateVisitorId()` はなければ作って保存する。localStorage が使えないときはどちらも null を返すので、呼び出し側は記録を省く
- `seo.ts`: `pageMetadata()`。canonical と OG を毎回まとめて指定する（子の `openGraph` は親を丸ごと置き換えるため）。`absoluteTitle` で「| 草野球マッチ」を付けずにそのまま使い、`image` でページ専用の OGP 画像にする
- `ogFont.ts`: OGP 画像用の日本語フォントの読み込み `loadJapaneseFont()`
- `og/`: OGP 画像・シェア画像の部品（ImageResponse 用）。`brand.tsx` 色・ロゴ `BrandMark`・文字の幅の見積もり `fitText()`／`fitFontSize()`（Satori は文字幅を測れないので、長いチーム名は文字数で切る）・`ogImage()`（使う文字だけフォントを読む）。`scoreboardImage.tsx` スコアボードの画像 `scoreboardImage()` と、試合の記録から作る `scoreboardFromRecords()`（シェア画像でも使う）。`teamImages.tsx` 公開チームの共通画像・成績の画像
- `publicTeamJsonLd.ts`: 公開チームのページのパンくず `publicTeamCrumbs()` と構造化データ（`sportsTeamLd()`・`sportsEventLd()`・`breadcrumbLd()`）。出力は `components/JsonLd.tsx`（`<` をエスケープする）
- `games.ts`: 試合の定数（種類・守備の記録方式とその説明・予定イニングと打順人数の範囲・チーム設定「成績の設定」の初期値と範囲・少年野球の区分 `TEAM_CATEGORIES`・`TEAM_CATEGORY_LABELS`・`isYouthCategory()`／球数の数え方 `PITCH_COUNT_MODES`・`defaultPitchCountMode()`／区分ごとの球数の上限 `PITCH_LIMIT_PRESETS`／学年 `GRADES`・`gradeLabel()`）と計算（`gameScore()` 得点、`gameResult()` 勝敗、`seasonYear()`・`seasonRange()`・`seasonLabel()` 年度、`gameDateLabel()`）
- `scoring/`: スコアの計算（画面・保存から独立した純粋な関数。テストあり）
  - `notation.ts`: `plateNotation()` 打席の短い表記（「右安」「遊ゴ」「三振」「四球」「左本」「左２」「中飛」「遊失」など。位置は打球方向、なければ守備者の並びの最初）
  - `boxscore.ts`: `computeBoxScore()` スコアページの集計（回ごとの得点。後攻が勝って行わなかった裏は x、サヨナラは「2x」。安打・失策、打撃の表（交代した人は字下げの行、同じ人の守備位置の変更は1行）、相手の打撃、投手）。`errorsByFielder()` 守備の失策をその時その守備位置にいた選手に付ける（打席の失策出塁は `fielders` の最後の数字、打席の間の失策は `runner_events.error_position`）
  - `decisions.ts`: `suggestDecisions()` 投手の勝・敗・S・H の候補（勝: 最後に勝ち越したときの投手。先発が規定（予定7回以上は5回、未満は4回）に足りなければ救援で投球回が一番多い投手。敗: 決勝点を許した投手。S: 最後の投手でリード3点以内か3回以上。H: 途中の救援でリード3点以内で登板しリードを保った投手）
  - `edit.ts`: あとからの打席の修正 `replacePlate()`・削除 `deletePlate()`・挿入 `insertPlateBefore()`。変えたあとは `reconcile()` で以降の記録を順に読み直す（通し番号の振り直し、回・塁状況・アウト数・走者の付け替え。塁にいなくなった走者の動きは消す）。アウトをヒットに直すと、次のアウトが前の回に入るなど、回の区切りも変わる
  - `state.ts`: `computeGameState()` 打席と走者の動きから、今の回・表裏・アウト・塁上・得点・次の打者（守備なら相手の打順と自チームの今の投手）・試合が終わったか（`over`）を出す。1回表から順に、終わっていない最初の回が今の回。攻撃と「相手も1打席ずつ」の守備は3アウト、「投手ごとの合計」の守備は相手の得点（`opponent_innings`）を入れたら終わり。試合終了は `gameOver()`: 予定イニングの裏まで終わった（同点なら延長で予定イニングを増やして続ける）、最終回以降の裏で後攻が勝ち越した（サヨナラ）、最終回の裏の前に後攻がリード（裏は不要）、時間切れ・コールド（`end_reason`）。`fielderAt()` はその打席の時にその守備位置にいる選手（投手・失策の記録先）。同じ打席の走者の動き、または打席の間のプレー（`plate_appearance_id` が null で同じ `seq` の行）はまとめて1つのプレーとして適用する。塁上の走者に代走・臨時代走が出ていれば置き換える（`substituteRunners()`）。打席の途中で3アウトになったら、次の回はその打席を終えていない打者から。守備の回は、3アウト・合計モードの回の得点・画面で「進む」を押した回で終わり扱い
  - `predict.ts`: `predictPlay()` 打席結果ごとの走者の動き・打点の予想、`rbiFor()` 打点のルール（失策・併殺・振り逃げでの得点、暴投・捕逸などでの得点は打点なし、押し出しはあり）。3アウト目が入るプレーでは得点を予想しない。併殺は一塁走者（いなければ先の塁の走者）と打者をアウトにする
  - `between.ts`: 打席の間のプレー（盗塁・盗塁死・暴投・捕逸・ボーク・牽制死・走塁死・失策）。`defaultTargets()` 対象の走者の初期値、`predictBetween()` 動きの予想（ボークは全員1つ進む、アウト系はアウト、ほかは1つ進む）、`buildBetweenRecord()`。`lastOperation()` / `withoutOperation()` 直前の操作（打席か打席の間のプレー）の取り消し。`lastOperationWithInnings()` は相手の回の得点（投手ごとの合計）も直前の操作に含める
  - `record.ts`: `buildPlateRecord()`（別名 `buildOffenseRecord`）入力した1打席を plate_appearances 1行と runner_events にする（攻撃・守備共通。先の塁の走者から順に seq を振る）。守備の得点には `earned` を入れる
  - `earned.ts`: `withEarned()` 守備の得点の自責点の予想。失策・妨害で出塁した打者、打席の間に失策で進んだ走者、捕逸で進んだ走者の得点と、その得点の動きの理由が失策・捕逸・妨害なら「自責なし」。失策出塁の打席で押し出されて進んだ走者は含めない
  - `pitching.ts`: `computePitchingLines()` 「相手も1打席ずつ」の試合の投手成績を打席の記録から計算（アウトはその時の投手、失点は走者を塁に出した投手）。`inningsLabel()`「5 1/3」、`pitchersInOrder()` 投手として出た人（登板順）
- `statFormulas.ts`: 成績の計算式（打率・出塁率・塁打・長打率・OPS・防御率・WHIP・奪三振率・与四球率）と表示 `formatRate()`・`formatEra()`。`stats.ts` と計算ツールで共通。ほかのファイルを import しない（ツールのページを軽く保つため）
- `statTools.ts`: 計算ツールの入力項目・計算例・`computeTool()`（`statFormulas.ts` の式を使う）と、投球回の入力 `parseInnings()`（「5回1/3」「5 1/3」「5.1」→ アウト数）。`statToolPages.ts` は各ページの文言
- `scorebookGuide.ts`: スコアブックの書き方ガイドの記事一覧（並び順＝前後の記事、タイトル・説明文・関連ツール）、`GUIDE_DRAFT`・Article の公開日と更新日（内容を直したら `GUIDE_MODIFIED` を更新）、`guideMetadata()`
- `stats.ts`: チームの基本成績の集計（純粋な関数。テストあり）。`computeStats()` 確定した試合だけを打撃・投手・チームに集計（選手は `game_lineups.player_id` でまとめる。投手は合計モードなら `pitching_summaries`、1打席ずつなら `computePitchingLines()`。防御率・奪三振率・与四球率は `innings_per_game` で換算、勝率は引き分けを除く。出塁率・長打率・OPS・WHIP、得点圏打率（`runners_before & 6`）・対右／対左の打率（`opp_pitcher_throws`、左右なしの打席は除く）も出す。得点圏・対左右は打席の記録からだけ計算し、打数0なら null で「-」。式は `statFormulas.ts`）、`filterGames()` 年度・種類・大会の絞り込み、`seasonsOf()`・`tournamentsOf()`、`formatRate()`・`formatEra()`、規定 `qualification()`・`isQualifiedBatter()`・`isQualifiedPitcher()`・`formatQualify()`。ランキング `computeRankings()`（打撃: 首位打者・最多本塁打・打点・安打・盗塁・最高出塁率・OPS、投手: 最優秀防御率・最多勝・奪三振・セーブ・最高WHIP（低い順）。上位3位まで、同じ値は同順位で3位に並べば全員。率の部門は規定以上だけで、いなければ `noQualified`。数の部門は0を載せない。`exclude` で助っ人を除く）
- `teamStatsData.ts`: `loadTeamStatsGames()` チームの確定した試合を成績の集計の形（`StatsGame`）で読む（サーバー専用。成績の画面と選手の個人ページ、公開ページで共通。クライアントは引数で渡す）
- `publicTeam.ts`: 公開ページの読み込み（サーバー専用、匿名クライアント）。`getPublicTeam()`（`stats_public` のチームだけ、ほかは null）、`getPublicPlayers()`（`player_profiles`）、`getPublicStatsGames()`（`guest_name` を外す）、`getPublicGame()`（試合1件を記録ごと）、`publicTeamPaths()`、`publicOgPaths()`、`statsSettings()`、`gameSummary()`
- `statColumns.ts`: 成績の表の列（`BATTING_COLUMNS`・`PITCHING_COLUMNS`）。成績の画面と選手の個人ページで共通
- `playerStats.ts`: 選手の個人ページの集計（純粋な関数。テストあり）。`playerStats()` 期間の成績（`computeStats()` からその選手の行を取り出すので成績の画面と一致）、`seasonTable()` 年度別＋通算、`gameLogs()` 試合ごとの記録、`sprayPoints()`・`filterSpray()`・`sprayShares()` 打球方向の分布図（左・中・右は打球方向の守備位置で分け（左＝三・遊・左、中＝投・捕・中、右＝一・二・右）、位置がなければ本塁からの角度。ゴロ／フライ・ライナーは結果から（安打・失策出塁は種類なし））
- `lineup.ts`: 打順と交代の扱い（`LineupRow`、今その打順にいる人 `currentRow()`、守備位置の重複、再出場できる人、交代の種類）。ゲストが前に使った名前（localStorage `guest_player_names`）と、名簿の案内を閉じた印（`hide_roster_tip`）
- `gameRecords.ts`: 試合の記録（打順・交代・打席・走者の動き・相手の打順・相手の回の得点・予定イニング・終わり方・投手ごとの合計）を端末（localStorage `score_draft:{gameId}`）に保存し、裏でまとめて送る `useGameRecords()`。打席入力と打順の画面が使う。`rebaseDraft()` は試合情報の保存のあとに基準の updated_at を進め、予定イニングも合わせる。`recordsFromServer()` はサーバーから読んだ行から記録の形を作る
- `recordSenders.ts`: 記録をまとめて送る。チームは `sendTeamRecords()`（端末にない行を delete、ある行を upsert（pitching_summaries を含む）、最後に games の opponent_lineup・opponent_innings・scheduled_innings・end_reason を更新して updated_at を進める）、ゲストは `sendGuestRecords()`（save_guest_game）
- `useGuestGame.ts`: ゲストの試合をトークンを確かめてから読むフック、`saveScoreGame()`（変えた項目だけ渡し、ほかの子の行は読んだものを送り返す）
- `guestImport.ts`: ゲストの試合の取り込みの共通処理。`listImportableGames()` この端末にトークンがあり、まだ取り込まれていない試合（端末にトークンがなければ通信しない。`pending` は送信待ちの記録があるか）、`isImportedGame()`、打順の名前の比較用 `normalizeName()`
- `loginNotice.ts`: ログイン直後の印の Cookie 名（`just_logged_in`。サーバーとブラウザの両方から読むので単独のファイル）
- `guestGames.ts`: ゲストの試合の編集用トークンを試合IDとセットで localStorage（`guest_games`）に保存する。読み書きは try/catch で、使えないときは空として扱う。`guestEditUrl()` は編集用リンク（トークンは # の後ろでサーバーに送らない）
- `players.ts`: 選手名簿の定数と表示（守備位置 `FIELD_POSITIONS`、投打の選択肢、`handednessLabel()`、背番号順の `comparePlayers()`）
- `types.ts`、`prefectures.ts`: 型と定数（移動できる範囲の選択肢は `TRAVEL_RANGES`）
- `municipalities.ts`: 全国の市区町村一覧 `MUNICIPALITIES`（都道府県ごと、`{ code, name }`）
  - 総務省「全国地方公共団体コード」（令和6年1月1日更新）から生成した静的データ。政令指定都市は市単位、東京23区は区ごと
  - 同じ都道府県内に同名の団体がある（北海道の「泊村」）ので、区別が必要なときは `code` を使う

## 日付

「今日」の判定は必ず `todayJST()` を使う。サーバーは UTC で動くため、`new Date()` から日付を取り出すと日本時間とずれる。`created_at` などの月日表示は `jstMonthDay()` を使う。

`renewed_at` や `expires_at` のような時刻の比較・保存は `new Date().toISOString()` のままでよい。

## Supabase クライアントの使い分け

| import | 用途 |
|---|---|
| `@/lib/supabase`（`supabase`） | Cookie を読まない匿名クライアント。誰でも見られるデータの読み取りと Realtime に使う。サーバー・ブラウザの両方で使える |
| `@/lib/supabase/client`（`createClient()`） | Client Component でログイン状態が関わる処理。投稿・更新・削除はこちら |
| `@/lib/supabase/server`（`await createClient()`） | Server Component、Route Handler でログイン状態が関わる処理 |

匿名クライアントで書き込むと、ログイン中でも未ログイン扱いになり RLS で拒否される。

## テーブルと RLS の考え方

権限は画面ではなく RLS で守る。「チームの管理者」は `team_members` の行があることで、判定は `is_team_member(team_id)`（security definer）に統一している。管理者に役割の差はない。

| テーブル | 内容 | 読み取り | 書き込み |
|---|---|---|---|
| `match_posts` | 全種類の募集（`post_type`: `match`、`helper`、`member`） | 誰でも（連絡先3列を除く） | 下記 |
| `chats` | 募集の公開チャット | 誰でも | ゲスト可。`team_id` 付きはそのチームの管理者のみ |
| `teams` | チーム本体（非公開の連絡先を含む） | 管理者のみ | 作成はログインユーザー、更新・削除は管理者 |
| `team_profiles`（ビュー） | チームの公開情報。連絡先は `contact_public` のときだけ返す | 誰でも | 不可 |
| `team_members` | チームの管理者 | 同じチームの管理者 | 追加は関数・トリガー経由のみ。削除は管理者 |
| `team_invites` | 招待リンク | 管理者 | 管理者。受諾は RPC `accept_team_invite` |
| `post_views` | 募集の閲覧（同じ端末は1募集1日1回） | 不可（関数経由） | 不可（関数経由） |
| `post_likes` | 募集の「気になる」（同じ端末は1募集1回） | 不可（関数経由） | 不可（関数経由） |

`match_posts` の書き込み権限:

- ゲストの対戦相手募集（`team_id` なし）: 誰でも投稿・更新できる。削除はできない
- チームの対戦相手募集: そのチームの管理者のみ
- 助っ人・メンバー募集: `team_id` 必須で、そのチームの管理者のみ

他チームの情報を読むときは `teams` ではなく `team_profiles` を使う。`teams` に公開する列を足したら、`team_profiles` にも末尾に足す（`create or replace view` は列を末尾にしか追加できない）。

`match_posts` と `teams` の `city`（市区町村名）と `travel_range`（`市内のみ`、`30分圏内`、`1時間圏内`、`県内どこでも`）は任意項目で、既存データは null。`travel_range` は check 制約で値を制限している。チームの city は新規登録では必須、既存チームの編集では任意。

`match_posts` の連絡先（`contact_email`、`contact_phone`、`contact_other`）:

- `select` は列単位の権限で、anon / authenticated は連絡先3列を読めない。`select('*')`、連絡先列の指定、連絡先列での絞り込みはいずれも権限エラーになる
- 列を追加したら、公開する列を `grant select (列名)` し、`POST_COLUMNS` にも足す
- 読むときは `get_post_contacts(post_id)` を使う。返すのは掲載中の募集（`status = '募集中'` で、対戦相手・助っ人は試合日が今日（日本時間）以降、メンバーは `renewed_at` が60日以内）か、呼び出した人がそのチームの管理者のときだけ。それ以外は null
- 書き込みは今までどおり `insert` / `update` でできる
- 掲載が終わったゲスト募集の編集画面では連絡先を読めないので、空欄の項目は送信せず既存の値を残す（`PostForm` の `contactsHidden`）

閲覧数と気になる（`post_views`、`post_likes`）:

- 両テーブルとも API から直接は読み書きできない。下の関数（security definer）だけを使う。どれも `visitor_id`（`lib/visitor.ts`）を渡す
  - `record_post_view(p_post_id, p_visitor_id)`: 閲覧を記録。同じ端末は1日（日本時間）1回まで。そのチームの管理者と、ゲスト募集を投稿した端末の閲覧は記録しない。募集詳細の `RecordPostView` が表示後に呼ぶ（ボットらしき User-Agent と「終了しました」表示の募集では呼ばない）
  - `like_post(p_post_id, p_visitor_id)` / `unlike_post(p_post_id, p_visitor_id)`: 気になるの追加・取り消し。ログイン中なら `user_id` も残る。そのチームの管理者や、ゲスト募集を投稿した端末が呼んでも記録しない
  - `get_post_like_counts(p_post_ids[], p_visitor_id?)`: 気になる数を複数の募集でまとめて取得（最大200件、誰でも可）。0件の募集は行を返さない。`liked` はその端末が付けたか
  - `get_post_view_count(p_post_id, p_visitor_id?)`: 閲覧数（のべ）。チームの募集はそのチームの管理者、ゲスト募集は投稿した端末（`creator_visitor_id` が一致）だけ。それ以外は null
  - `get_post_view_counts(p_post_ids[], p_visitor_id?)`: 閲覧数を複数の募集でまとめて取得（最大200件）。見られる人の判定は `get_post_view_count` と同じで、見られない募集は null
- 表示: マイページの募集一覧と、募集詳細（管理者か投稿した端末のときだけ）に「閲覧◯回・気になる◯件」を出す（`PostStats`、`lib/postStats.ts`）
- `match_posts.creator_visitor_id`: ゲスト募集を投稿した端末。投稿時に保存し（`PostForm`、`QuickPostPage`）、select は grant していないので API からは読めない
- 端末IDは作り直せるため、閲覧数・気になる数の水増しを完全には防げない（同じ端末の連打を防ぐだけ）

トリガーと定期処理:

- `lock_post_ownership`: `team_id`、`created_by`、`post_type`、`source_post_id`、`creator_visitor_id` は投稿後に付け替え不可
- `check_post_source`: 助っ人募集の引き継ぎ元は同じチームの対戦相手募集のみ
- `delete_team_only_posts`: チーム削除で助っ人・メンバー募集も削除。対戦相手募集はゲスト募集として残る
- `prevent_removing_last_member`: 最後の管理者は削除不可
- `purge_expired_member_contacts`: pg_cron で毎月2日 03:00（日本時間）に実行。365日超のメンバー募集の連絡先を空にする

ロゴは Storage の `team-logos`（`{team_id}/logo`）で、書き込みは管理者のみ。

## スコア機能のテーブル

仕様は `docs/score-spec.md`。マイグレーションは `20261127000000_score_tables.sql`（段階①のデータのみ。画面はまだない）。

| テーブル | 内容 | 読み取り | 書き込み |
|---|---|---|---|
| `teams` の追加列 | `stats_public`（初期 false）、`innings_per_game`（7）、`qualify_pa_rate`（2.0）、`qualify_ip_rate`（1.0）、`season_start_month`（1）。`team_profiles` にも末尾に追加済み | | |
| `players` | 選手名簿（本名 `real_name` を含む） | 管理者のみ | 管理者 |
| `player_profiles`（ビュー） | 選手の公開情報（`real_name` なし）。成績公開チームと自チームの選手だけ返す | 誰でも | 不可 |
| `games` | 試合。`team_id` が null ならゲストの試合 | チームの試合: 管理者か `stats_public` なら誰でも。ゲストの試合: 直接は読めない | チームの試合: 管理者。ゲストの試合: 関数経由のみ |
| `game_memos` | チームの試合のメモ（1試合1行、1000文字まで）。`games.memo` から移した（マイグレーション `20261216000000_game_memos_admin_only.sql`） | 管理者のみ（`can_edit_game`。成績公開でも anon・ほかのログインユーザーは読めない） | 管理者 |
| `game_lineups` | 打順・出場（先発と交代）。チームは `player_id`、ゲストは `guest_name`（と任意の `guest_bats`、`guest_throws`） | 試合と同じ（`can_view_game`） | 試合と同じ（`can_edit_game`） |
| `plate_appearances` | 打席。攻撃は `batter_lineup_id`、守備は `opponent_batting_slot` ＋ `pitcher_lineup_id` | 同上 | 同上 |
| `runner_events` | 走者の動き。打席の間の盗塁などは `plate_appearance_id` が null | 同上 | 同上 |
| `pitching_summaries` | 守備を「投手ごとの合計」で記録する試合の投手成績。`order_no` は登板順 | 同上 | 同上 |
| `pitching_decisions` | 勝・敗・S・H（W/L/S は1試合1人まで） | 同上 | 同上 |
| `player_season_imports` | 過去データ（選手ごとの年度合計、`p_` 始まりが投手） | 管理者か `stats_public` なら誰でも | 管理者 |
| `guest_game_secrets` | ゲストの試合の編集用トークンのハッシュと作った端末 | 不可（関数だけ） | 不可（関数だけ） |
| `team_share_links` | 保護者向けリンク（1チーム1行。トークンのハッシュ・発行日・停止）。下の「少年野球対応」 | 不可（関数だけ） | 不可（関数だけ） |

少年野球対応（仕様は `docs/score-spec.md` の「9. 少年野球対応」。マイグレーション `20261216100000_youth_baseball.sql`。設定画面まで。球数の入力・警告・保護者向けリンクの画面はまだない）:

- `teams`: `team_category`（`一般`／`学童`／`中学`／`その他`、初期値 `一般`。`team_profiles` の末尾にも追加）、球数の上限 `pitch_limit_day`・`pitch_limit_week`・低学年（4年生以下）の `pitch_limit_day_lower`・`pitch_limit_week_lower`（null なら警告なし。公開しない）、`pitch_warn_margin`（警告の余裕、初期10）。学童の初期値（70・210・60・180）は DB には入れず、区分を選んだときに画面で `PITCH_LIMIT_PRESETS`（`lib/games.ts`）を入れる
- `players.grade`（任意）: 1〜6=小学1〜6年、7〜9=中1〜中3。低学年は `grade <= 4`（`LOWER_GRADE_MAX`）。`player_profiles` には出さない
- `games.pitch_count_mode`（`none`／`per_pitch`／`per_pa`、初期値 `none`）、`games.guest_pitch_limit`（ゲストの試合の1日の上限。チームの試合では null だけ（check 制約）。`import_guest_game` で null にする）
- `plate_appearances.pitches`（球数、数えていなければ null）・`pitch_sequence`（`B`=ボール、`S`=ストライク、`F`=ファウル、`X`=打球。`^[BSFX]{0,99}$`）、`pitching_summaries.pitches`。数値はすべて0以上の check 制約
- 端末保存と送信: `PlateAppearance` と `PitchingSummaryRow` に任意の `pitches`（・`pitch_sequence`）。チームの送信は `PA_COLUMNS`・`SUMMARY_COLUMNS` に含め、ゲストは `save_guest_game` が保存する。`create_guest_game`・`save_guest_game` は `pitch_count_mode`・`guest_pitch_limit` も受け取る（送らなければ今の値を残す）
- 保護者向けリンクの関数（security definer）: `issue_team_share_link(p_team_id)` → トークン平文（管理者のみ。発行と作り直しで古いトークンは無効。平文を受け取れるのはこの時だけ）、`set_team_share_link_disabled(p_team_id, p_disabled)`（管理者のみ。停止・再開）、`get_team_share_link(p_team_id)` → `(issued_at, disabled)`（管理者のみ）、`get_shared_team_stats(p_token)` → jsonb（誰でも。トークンが違うか停止中なら null。`team`（公開情報と成績の設定・球数の上限）、`players`（表示名など。`real_name`・学年は返さず `lower_grade` だけ）、`games`（確定した試合ごとに `game`・`lineups`（`name` は表示名、`guest_name` なし）・`plate_appearances`・`runner_events`・`pitching_summaries`・`pitching_decisions`）。`opponent_lineup`（相手の子どもの名前）・`guest_pitch_limit`・メモは返さない）
- 設定画面: 区分と球数の上限はチーム設定（`TeamForm`）、学年は選手名簿、球数の数え方は試合情報のフォーム（下の「試合の画面」）。球数の入力画面と警告はまだない
- 未実装: 学童・中学のチームの一般公開を試合一覧とスコアボードだけにする制限。公開ページの画面と合わせて RLS・関数に入れる

データの決まり:

- 選手は `game_lineups.id` で指す。打席・走者・投手成績・勝敗はすべて `game_lineups` を参照し、同じ試合の行しか指せない（`(id, game_id)` の複合外部キー）。成績を選手ごとに集計するときは `game_lineups.player_id` で束ねる
- 得点は `runner_events.to_base = 'H'` の行。打者自身の進塁・得点も `from_base = 'B'` の行として記録する（本塁打なら B → H）。`earned`（自責点か）は守備時の得点だけ
- 投球回はアウト数（`outs`）で保存し、表示で「5 1/3」にする
- `plate_appearances.runners_before` は塁状況のビット和（1=一塁、2=二塁、4=三塁）。得点圏は `runners_before & 6 <> 0`
- `plate_appearances.seq` は試合内で一意（`deferrable` なので `seq = seq + 1` のような一括の振り直しはできる）
- 打席結果・走塁の理由・守備位置などの値は check 制約で限定している。値を増やすときはマイグレーションで制約を作り直す
- `games.status` は `入力中`／`確定`。成績の集計は確定した試合のみ（DB では強制していない）

権限の判定（security definer）:

- `can_edit_game(game_id)`: チームの試合で、そのチームの管理者か
- `can_view_game(game_id)`: チームの試合で、管理者か `stats_public` か（ゲストの試合は false）
- `can_view_team_stats(team_id)`: 管理者か `stats_public` か

トリガー:

- `players_lock_team`: 選手のチームは変えられない
- `games_lock_team`: 試合の `team_id` は付いたら変えられない（ゲスト→チームの取り込みだけ可）
- `game_lineups_check_player`: チームの試合は同じチームの名簿の選手が必須、ゲストの試合は `player_id` 不可
- `games_check_links`: `opponent_team_id`、`source_post_id` はチームの試合だけ
- 選手は試合に出ていると削除できない（退団は `active = false`）。チーム削除では試合・選手ごと消える
- 試合の画面: 試合情報のフォーム `GameInfoForm` はゲスト・チーム共通（自チーム名はゲストだけ）。終わり方（`end_reason`）は確定時に入れるのでフォームにない。打順人数は「9人／全員打ち（10〜30人）」。予定イニングの初期値はチームなら `teams.innings_per_game`、ゲストは7。「球数を数える」（`pitch_count_mode`。数えない／1球ずつ／打席ごと、説明は `PITCH_COUNT_MODES`）の新しい試合の初期値は `defaultPitchCountMode()`（学童・中学のチームは1球ずつ、ほかとゲストは数えない）。ゲストは数えるときだけ「1日の球数上限（任意）」（`guest_pitch_limit`。数えないときと、チームの試合は null）。入力画面が未対応なので「球数の入力は準備中です」と出している（入力のタスクで消す）。メモはチームの試合だけ（`initialMemo` を渡したときに入力欄を出し、下に「メモはチームの管理者だけが見られます」）。保存は `game_memos` に upsert（空なら delete）で、games の updated_at は変えない。ゲストの試合にはメモがない（`create_guest_game`・`save_guest_game` は memo を受け取らない）
- ゲストの試合の画面は匿名クライアント（`@/lib/supabase`）で関数を呼ぶ。試合情報だけを保存するときも、`get_score_game` で読んだ子の行を `save_guest_game` にそのまま送り返す（送らないと消える）
- 打順と交代（`game_lineups`）: 先発は `entry_type = 先発`・`entered_at` null。交代は同じ `batting_slot` に行を足し、`entered_at`（何打席目から）→ `created_at` の順に並べて最後の行が今いる人。臨時代走・臨時代打は今いる人に数えない。投手交代は `entry_type = 守備`・`position = 1`。DH のときの投手は `batting_slot` null の行。再出場は先発で出て今は交代している人だけ
- 試合の記録の端末保存と送信（`useGameRecords`）:
  - 入力・取り消し・打順の保存のたびに、まず端末に保存して画面をすぐ進め、サーバーへは裏で送る（入力は通信を待たない）。送っていない変更の数（未送信◯件）も端末に残す
  - 画面を開いたとき、送っていない端末の記録があれば、サーバーの記録より優先して表示して送り直す。送り直しは online イベント・画面に戻ったとき・15秒ごと
  - 送るときは記録を丸ごと送る。送る前の games.updated_at が前回送ったときと違えば、ほかの端末も入力している（conflict）。後から送った方が勝ち、画面に「ほかの端末でも入力されています。最新の内容に置き換えました」と出す
  - 打席・走者の記録が参照している出場の行は、打順の画面から消せない（`referencedLineupError()`。消すと送信が失敗し続けるため）
  - 試合情報の画面で保存したら `rebaseDraft()`（自分の保存を conflict と取り違えないため）。ゲストは送っていない端末の記録も一緒に送る
  - 電波がなくても画面を開き直せるように、打席入力・打順の画面（とその JS）は Service Worker（`public/score-sw.js`、登録は `OfflineSupport`）がキャッシュする。ほかのページには触れない。ゲストの画面は、サーバーに届かないときは端末の記録で開く（`GuestGameGate`）
  - 名簿への助っ人の追加は、つながっているときだけ（記録とは別にすぐ保存する）
- 守備の記録:
  - 「投手ごとの合計」: 守備の回は相手のこの回の得点を入れて「この回を終える」（`games.opponent_innings` の回の位置に保存）。投手成績は「投手成績」シートで投手ごとに手で入れる（`pitching_summaries`、`order_no` は登板順）。失点の合計と相手の得点が合わなければ警告（保存はできる）
  - 「相手も1打席ずつ」: 攻撃と同じ流れで相手の打席を記録（`opponent_batting_slot`、`pitcher_lineup_id` は今の投手）。失策出塁は失策した守備者1人を `fielders` に入れ、その時その守備位置にいた選手に記録する（打席の間の失策は `runner_events.error_position` に入れる）。投手成績は打席の記録から計算して表示する
  - 投手は守備位置1の選手（DH なら打順の外の投手）。投手交代は打順・交代の画面で
- 試合の終わり: 終わったら「お疲れさまでした」画面（スコア、試合情報の画面へ、ゲストにはチーム登録の案内（閉じたら `hide_game_end_team_promo`））。同点で予定の回が終わったら「延長する」（`scheduled_innings` を1増やす）。「試合終了」ボタンで時間切れ・コールド（`end_reason`）、「試合を再開する」で `通常` に戻す。没収と勝敗の手入力は確定のときに入れる
- スコアページ（`ScoreSheet`）: 上部（日付・種類・大会名・場所、得点、確定なら勝敗、終わり方）、スコアボード、打撃（打数・安打・打点・得点・三振・四球・盗塁・失策と各打席の短い表記）、投手（投球回・打者数・被安打・被本塁打・奪三振・四球・死球・失点・自責点と勝敗S）、「相手も1打席ずつ」なら相手の打撃。表は横にスクロールし、選手名の列は固定
  - 確定（`ConfirmGameSheet`）: 終わり方（通常・時間切れ・コールド・没収）、勝敗は得点から（没収だけ手で）、投手の勝敗S は候補を出して選び直せる。`games.status = 確定`、`pitching_decisions` を保存。ゲストが確定したら「この試合をチームの成績として残しましょう」（閉じたら `hide_confirm_team_promo`）
  - 確定した試合を直すとき（打席入力・打順・打席の修正）は「入力中に戻して修正しますか？」で `入力中` に戻す
  - 打撃の表の打席を押すと、その打席の修正・削除、その前への挿入（`PlateEditSheet`）
  - 確定・修正も記録の端末保存と送信（`useGameRecords`）に乗せている（`GameRecords` に status・forfeitResult・pitchingDecisions）
- `runner_events.error_position`（1〜9）: 守備の回の打席の間の失策をした守備位置（「走者のプレー」で失策を選ぶと選ぶ）。reason が失策のときだけ入れられる（check 制約）。マイグレーション `20261204000000_runner_error_position.sql`
- 打席の間のプレーは runner_events だけ（`plate_appearance_id` null）。1つのプレーの行は同じ `seq` にする。reason はプレーの種類と同じ名前（盗塁・暴投など）で、打点はつかない
- runner_events の reason: 打者の動きは安打・凡打が「打球」、四死球が「四死球」、三振・振り逃げが「その他」、失策出塁は「失策」、野選は「野選」、妨害は「妨害」
- 打順の保存: チームは消した行を delete してから残りを upsert、ゲストは `save_guest_game` で丸ごと入れ替え（`created_at` は送った値が残る）
- `games.opponent_lineup`（text[]）: 相手の打順の名前。打順番号 = 位置 + 1、名前は任意で末尾の空欄は保存しない。守備を「相手も1打席ずつ」で記録する試合だけで使う
- `/scores`（紹介ページ）だけ index で sitemap に載せる。`/scores/` の下（試合・作成・編集・入力・打順）は noindex で sitemap から外している（`next-sitemap.config.js` の exclude。`/og/*` の OGP 画像も外す）。成績を公開しているチームのページ（チーム・試合一覧・成績・確定した試合・出場した選手）は `app/team-sitemap.xml/route.ts` がアクセス時に作り（1時間ごと）、robots.txt の `additionalSitemaps` から参照する
- 名簿画面（`/mypage/players`）は `game_lineups(count)` と `player_season_imports(count)` で記録の有無を取り、記録がない選手にだけ削除ボタンを出す（過去データを取り込んだ選手も、削除すると取り込み分が消えるので削除させない）。表示名は必須で、本名と同じなら保存前に公開されることを確認する

ゲストの試合の関数（すべて security definer。`p_token` は編集用トークンの平文で、DB には SHA-256 のハッシュだけ保存）:

- `create_guest_game(p_visitor_id, p_game jsonb)` → `(game_id, edit_token)`: 作成。トークンを平文で受け取れるのはこの時だけ。同じ端末（`visitor_id`）は1日（日本時間）10試合まで（`guest_game_daily_limit`）
- `save_guest_game(p_game_id, p_token, p_game, p_lineups, p_plate_appearances, p_runner_events, p_pitching_summaries, p_pitching_decisions, p_expected_updated_at?)` → `(updated_at, conflict)`: 試合を丸ごと保存し、子の行は全部入れ替える。子の行の id はクライアントが決めて送る。`p_expected_updated_at` が今の値と違えば `conflict = true`（保存は後勝ちで行う）。`team_id`、`opponent_team_id`、`source_post_id`、`player_id` は無視する
- `check_guest_game_token(p_game_id, p_token)`: 編集用リンクのトークンが正しいか
- `delete_guest_game(p_game_id, p_token)`
- `get_score_game(p_game_id)` → jsonb（`game`、`lineups`、`plate_appearances`、`runner_events`、`pitching_summaries`、`pitching_decisions`）: `/scores/[id]` 用。ゲストの試合は id を知っていれば誰でも、取り込み済みの試合は `stats_public` か管理者のときだけ。選手名は `lineups[].name`（表示名か guest_name）。チームの試合の出場行（`player_id` あり）は `guest_name` を null にする（トリガー `game_lineups_clear_guest_name`、マイグレーション `20261212000000_public_stats_guest_names.sql`。取り込んだ試合でゲストのときの名前が公開されないように）
- `list_guest_games(p_game_ids[])`: 端末に保存した試合の一覧（最大50件）。得点も返す。取り込み済みは `imported = true` だけ
- `import_guest_game(p_game_id, p_token, p_team_id, p_player_map jsonb)`: チームへの取り込み（ログイン必須・管理者のみ）。`p_player_map` は `{ "<game_lineups.id>": "<players.id>" }` で全員分。名簿にない選手は先に `players` に追加しておく。取り込むとトークンは使えなくなる
- `purge_stale_guest_games()`: pg_cron で毎月3日 03:00（日本時間）に実行。チームに取り込まれず1年更新のないゲストの試合を削除

ゲストの試合の取り込み（`/mypage/games/import`、`GuestGameImporter`）:

- 対象はこの端末に編集用トークンがある（作った・編集用リンクで開いた）、まだ取り込まれていない試合。送信待ちの記録（`hasPendingDraft()`）がある試合は、送信が終わるまで選べない
- 案内「この端末に取り込める試合が◯件あります」（`ImportableGamesBanner`）はチームホームと `/mypage/games` の上部。ログイン直後は `/auth/callback` が `just_logged_in` の Cookie（5分）を付け、`AfterLoginImportNotice`（`app/layout.tsx`）が1回だけ閉じられる案内を出す（管理チームがあるときだけ。チームホーム・試合一覧では出さない）
- 打順の名前は試合ごとに名前でまとめ、「名簿から選ぶ／名簿に新しく追加／助っ人として名簿に追加」を選ぶ。初期値は表示名か本名が同じ選手（在籍中を先）、なければ新しく追加。新しく追加する選手は投打（`guest_bats`、`guest_throws`）を引き継ぎ、複数の試合で同じ名前・同じ種類なら1人だけ追加する
- 1試合ずつ、トークンを確かめる → 必要な選手を名簿に追加 → `import_guest_game`。失敗した試合は理由を出し、その試合のために追加した選手は消す（取り込めた試合はそのまま）。成功したら端末のトークン（`removeGuestGame()`）と記録（`clearDraft()`）を消す
- 取り込み先のチームが `stats_public = false` なら、取り込み前に「閲覧用リンクはチームの管理者以外見られなくなります」と出す

新しいテーブルは API に自動では公開されないので、マイグレーションで `grant` を明示している（スコアのテーブルを足すときも同じ）。

スキーマ変更は `supabase/migrations/` に追加する。`supabase/schema.sql` にはチーム機能以降が反映されていないので、現在の定義はマイグレーションを見る。
