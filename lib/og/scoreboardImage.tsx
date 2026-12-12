// スコアボードの画像（1200×630）。公開チームの試合の OGP 画像（/og/teams/[id]/games/[gameId]）で使い、
// 後のシェア画像でも同じ部品を使う。データは scoreboardFromRecords() で試合の記録から作る
import type { PitchingSummaryRow } from '../gameRecords'
import { gameDateLabel } from '../games'
import type { LineupRow } from '../lineup'
import { computeBoxScore, type Totals } from '../scoring/boxscore'
import type { ScoringGame } from '../scoring/state'
import type { PlateAppearance, RunnerEvent } from '../scoring/types'
import type { EndReason, GameType } from '../types'
import { BrandMark, fitFontSize, fitText, OG_COLORS as C, ogImage, SITE_HOST } from './brand'

export interface ScoreboardImageData {
  // 先攻・後攻のチーム名
  topName: string
  bottomName: string
  // 回ごとの表示（'' は未実施、'x' は行わなかった裏、'2x' はサヨナラ）
  top: string[]
  bottom: string[]
  topTotals: Totals
  bottomTotals: Totals
  // 結果（team の勝ち・負け、または引き分け）。試合中なら null
  result: { team: string; outcome: '勝ち' | '負け' | '引き分け' } | null
  date: string
  gameType: GameType
  tournament: string | null
  venue: string | null
  endReason: EndReason
}

// 試合の記録からスコアボードの画像のデータを作る（ourName = 記録したチーム）
export function scoreboardFromRecords(input: {
  game: ScoringGame & {
    game_date: string
    game_type: GameType
    tournament_name: string | null
    venue: string | null
    opponent_name: string
    end_reason: EndReason
    forfeit_result: '勝ち' | '負け' | null
    status: string
  }
  ourName: string
  rows: LineupRow[]
  pas: PlateAppearance[]
  events: RunnerEvent[]
  summaries: PitchingSummaryRow[]
}): ScoreboardImageData {
  const { game, ourName, rows, pas, events, summaries } = input
  const { line } = computeBoxScore({ game, rows, pas, events, summaries })
  const [ourTotals, oppTotals] = line.ourIsTop ? [line.topTotals, line.bottomTotals] : [line.bottomTotals, line.topTotals]
  const outcome =
    game.end_reason === '没収'
      ? game.forfeit_result
      : ourTotals.r > oppTotals.r
        ? '勝ち'
        : ourTotals.r < oppTotals.r
          ? '負け'
          : '引き分け'
  const result = game.status !== '確定' || !outcome ? null : { team: ourName, outcome: outcome as '勝ち' | '負け' | '引き分け' }
  return {
    topName: line.ourIsTop ? ourName : game.opponent_name,
    bottomName: line.ourIsTop ? game.opponent_name : ourName,
    top: line.top,
    bottom: line.bottom,
    topTotals: line.topTotals,
    bottomTotals: line.bottomTotals,
    result,
    date: game.game_date,
    gameType: game.game_type,
    tournament: game.tournament_name,
    venue: game.venue,
    endReason: game.end_reason,
  }
}

const PAD = 56
const NAME_W = 300
const TOTAL_W = 76

export async function scoreboardImage(d: ScoreboardImageData) {
  const [y] = d.date.split('-')
  const kind = d.gameType === '公式戦' ? d.tournament || '公式戦' : d.gameType
  const meta = fitText([`${y}年${gameDateLabel(d.date)}`, kind, d.venue].filter(Boolean).join('　'), 40)
  const innings = Math.max(d.top.length, d.bottom.length, 1)
  // 回の列は残りの幅を等分（延長で回が増えたら細く・文字も小さく）
  const inningW = Math.min(64, Math.floor((1200 - PAD * 2 - 48 - NAME_W - TOTAL_W * 3 - 8) / innings))
  const cellFont = Math.min(36, Math.floor(inningW * 0.62))
  const topName = fitText(d.topName, 14)
  const bottomName = fitText(d.bottomName, 14)
  const nameFont = Math.min(fitFontSize(topName, NAME_W - 24, 34, 20), fitFontSize(bottomName, NAME_W - 24, 34, 20))
  // 結果の帯。チーム名だけを短くして「の勝ち」は残す
  const headline = !d.result ? '試合中' : d.result.outcome === '引き分け' ? '引き分け' : `${fitText(d.result.team, 18)}の${d.result.outcome}`
  const ending = d.endReason !== '通常' ? `（${d.endReason}）` : ''
  // 見出しの両チーム名（左右に分け、長ければ小さく・切る）
  const sideName = (name: string) => fitText(name, 9)
  const headName = { top: sideName(d.topName), bottom: sideName(d.bottomName) }
  const headFont = Math.min(fitFontSize(headName.top, 330, 40, 22), fitFontSize(headName.bottom, 330, 40, 22))

  const cell = (v: string, key: string | number, w: number, bold = false, color: string = C.ink) => (
    <div
      key={key}
      style={{
        display: 'flex',
        width: w,
        justifyContent: 'center',
        fontSize: cellFont,
        fontWeight: bold ? 900 : 700,
        color,
      }}
    >
      {v}
    </div>
  )
  const totalsCells = (t: Totals, rowKey: string) =>
    (['r', 'h', 'e'] as const).map((k) => (
      <div
        key={`${rowKey}-${k}`}
        style={{
          display: 'flex',
          width: TOTAL_W,
          justifyContent: 'center',
          fontSize: k === 'r' ? 40 : 32,
          fontWeight: 900,
          color: k === 'r' ? C.green : C.ink,
        }}
      >
        {String(t[k])}
      </div>
    ))
  const teamRow = (name: string, runs: string[], totals: Totals, key: string, last: boolean) => (
    <div style={{ display: 'flex', alignItems: 'center', height: 78, borderBottom: last ? 'none' : `2px solid ${C.line}` }}>
      <div style={{ display: 'flex', width: NAME_W, fontSize: nameFont, fontWeight: 900, color: C.ink, paddingLeft: 8 }}>{name}</div>
      {Array.from({ length: innings }, (_, i) => cell(runs[i] ?? '', `${key}-${i}`, inningW))}
      <div style={{ display: 'flex', width: 2, height: 78, backgroundColor: C.line }} />
      {totalsCells(totals, key)}
    </div>
  )

  const text = [meta, headline, ending, headName.top, headName.bottom, topName, bottomName, ...d.top, ...d.bottom, 'RHE計試合中'].join('')

  return ogImage(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: C.bg, padding: `40px ${PAD}px`, fontFamily: 'Noto Sans JP' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <BrandMark size={44} />
        <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, color: C.mute }}>{SITE_HOST}</div>
      </div>

      <div style={{ display: 'flex', fontSize: 26, fontWeight: 700, color: C.sub, marginTop: 22 }}>{meta}</div>

      {/* 見出し: 先攻 4 - 3 後攻 と結果 */}
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 14 }}>
        <div style={{ display: 'flex', width: 340, justifyContent: 'flex-end', fontSize: headFont, fontWeight: 900, color: C.ink }}>{headName.top}</div>
        <div style={{ display: 'flex', fontSize: 76, fontWeight: 900, color: C.ink, margin: '0 28px', lineHeight: 1 }}>
          {`${d.topTotals.r} - ${d.bottomTotals.r}`}
        </div>
        <div style={{ display: 'flex', width: 340, fontSize: headFont, fontWeight: 900, color: C.ink }}>{headName.bottom}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
        <div
          style={{
            display: 'flex',
            fontSize: 28,
            fontWeight: 900,
            color: d.result ? '#FFFFFF' : C.sub,
            backgroundColor: d.result ? C.green : C.line,
            padding: '6px 28px',
            borderRadius: 999,
          }}
        >
          {headline + ending}
        </div>
      </div>

      {/* スコアボード */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          marginTop: 24,
          backgroundColor: C.surface,
          border: `2px solid ${C.line}`,
          borderRadius: 24,
          padding: '6px 22px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', height: 44, borderBottom: `2px solid ${C.line}` }}>
          <div style={{ display: 'flex', width: NAME_W }} />
          {Array.from({ length: innings }, (_, i) => cell(String(i + 1), `h-${i}`, inningW, false, C.mute))}
          <div style={{ display: 'flex', width: 2, height: 44, backgroundColor: C.line }} />
          {['R', 'H', 'E'].map((h) => (
            <div key={h} style={{ display: 'flex', width: TOTAL_W, justifyContent: 'center', fontSize: 26, fontWeight: 700, color: C.mute }}>
              {h}
            </div>
          ))}
        </div>
        {teamRow(topName, d.top, d.topTotals, 'top', false)}
        {teamRow(bottomName, d.bottom, d.bottomTotals, 'bottom', true)}
      </div>
    </div>,
    text
  )
}
