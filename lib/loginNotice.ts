// ログイン直後の印（/auth/callback が付け、AfterLoginImportNotice が読んで消す）。
// サーバー（Route Handler）とブラウザの両方から使うので、ほかの処理を読み込まないファイルに置く
export const JUST_LOGGED_IN_COOKIE = 'just_logged_in'
