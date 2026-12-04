// スコア機能のページか（下部タブ・ヘッダーの「スコア」を強調する）
// チーム: 試合一覧・試合の各画面・成績・選手名簿。ゲスト: /scores 以下
export function isTeamScorePath(pathname: string) {
  return (
    pathname === '/mypage/games' ||
    pathname.startsWith('/mypage/games/') ||
    pathname === '/mypage/stats' ||
    pathname === '/mypage/players'
  )
}

export function isGuestScorePath(pathname: string) {
  return pathname === '/scores' || pathname.startsWith('/scores/')
}
