/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: 'https://baseball-matching-eight.vercel.app',
  generateRobotsTxt: true,
  robotsTxtOptions: {
    policies: [
      { userAgent: '*', allow: '/' },
    ],
  },
  // /scores（スコア機能の紹介ページ）は載せ、その下の試合・入力の画面は載せない。/og/* は OGP 画像
  exclude: ['/login', '/mypage', '/mypage/*', '/auth/*', '/invite/*', '/scores/*', '/og/*'],
  // 動的に描画するページは自動収集されないため、明示的に追加する
  additionalPaths: async (config) =>
    Promise.all(['/teams', '/posts', '/posts?type=helper', '/posts?type=member'].map((p) => config.transform(config, p))),
  changefreq: 'daily',
  priority: 0.7,
}
