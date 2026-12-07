// スコアブックの書き方ガイドの図（SVG。サーバーで描くだけ）
import type { ReactNode } from 'react'

const POSITIONS: { n: number; name: string; x: number; y: number }[] = [
  { n: 1, name: '投手', x: 160, y: 178 },
  { n: 2, name: '捕手', x: 160, y: 268 },
  { n: 3, name: '一塁手', x: 232, y: 168 },
  { n: 4, name: '二塁手', x: 200, y: 122 },
  { n: 5, name: '三塁手', x: 88, y: 168 },
  { n: 6, name: '遊撃手', x: 120, y: 122 },
  { n: 7, name: '左翼手', x: 60, y: 70 },
  { n: 8, name: '中堅手', x: 160, y: 38 },
  { n: 9, name: '右翼手', x: 260, y: 70 },
]

// 守備位置の番号
export function FieldPositionsDiagram() {
  return (
    <figure className="space-y-1.5">
      <svg viewBox="0 0 320 300" role="img" aria-label="守備位置の番号の図。1投手、2捕手、3一塁手、4二塁手、5三塁手、6遊撃手、7左翼手、8中堅手、9右翼手" className="w-full max-w-sm mx-auto block">
        {/* 外野 */}
        <path d="M160 250 L20 110 Q160 -30 300 110 Z" fill="#dcefd9" stroke="#9cc79a" />
        {/* 内野 */}
        <path d="M160 250 L225 185 L160 120 L95 185 Z" fill="#e9d6b8" stroke="#c4a679" />
        {/* 塁 */}
        {[
          [225, 185],
          [160, 120],
          [95, 185],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x - 5} y={y - 5} width="10" height="10" fill="#fff" stroke="#888" transform={`rotate(45 ${x} ${y})`} />
        ))}
        <path d="M153 246 h14 v6 l-7 7 l-7 -7 Z" fill="#fff" stroke="#888" />
        {POSITIONS.map((p) => (
          <g key={p.n}>
            <circle cx={p.x} cy={p.y} r="13" fill="#14664A" />
            <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="15" fontWeight="bold" fill="#fff">
              {p.n}
            </text>
            <text x={p.x} y={p.y + 27} textAnchor="middle" fontSize="10.5" fill="#333">
              {p.name}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="text-xs text-center text-[var(--ink-mute)]">守備位置の番号（1〜9）</figcaption>
    </figure>
  )
}

// 1打席のマス（このガイドの説明用の簡単な形）
export function ScoreBoxDiagram() {
  return (
    <figure className="space-y-1.5">
      <svg viewBox="-20 0 360 200" role="img" aria-label="スコアブックの1マスの図。中央にダイヤモンドがあり、右下が一塁、右上が二塁、左上が三塁、左下が本塁" className="w-full max-w-sm mx-auto block">
        <rect x="70" y="20" width="160" height="160" fill="#fff" stroke="#555" strokeWidth="1.5" />
        <path d="M150 160 L210 100 L150 40 L90 100 Z" fill="none" stroke="#bbb" strokeDasharray="4 3" />
        <line x1="150" y1="20" x2="150" y2="180" stroke="#eee" />
        <line x1="70" y1="100" x2="230" y2="100" stroke="#eee" />
        <text x="190" y="150" textAnchor="middle" fontSize="13" fill="#14664A" fontWeight="bold">一塁</text>
        <text x="190" y="62" textAnchor="middle" fontSize="13" fill="#14664A" fontWeight="bold">二塁</text>
        <text x="110" y="62" textAnchor="middle" fontSize="13" fill="#14664A" fontWeight="bold">三塁</text>
        <text x="110" y="150" textAnchor="middle" fontSize="13" fill="#14664A" fontWeight="bold">本塁</text>
        <text x="250" y="150" fontSize="11" fill="#555">打席の結果</text>
        <text x="250" y="164" fontSize="11" fill="#555">（安打・四球）</text>
        <text x="250" y="62" fontSize="11" fill="#555">二塁へ進んだ</text>
        <text x="250" y="76" fontSize="11" fill="#555">理由</text>
        <text x="-16" y="62" fontSize="11" fill="#555">三塁へ進んだ</text>
        <text x="-16" y="76" fontSize="11" fill="#555">理由</text>
        <text x="-16" y="150" fontSize="11" fill="#555">アウト・</text>
        <text x="-16" y="164" fontSize="11" fill="#555">得点</text>
      </svg>
      <figcaption className="text-xs text-center text-[var(--ink-mute)]">1打席のマスの使い方の例（早稲田式に近い形。流派によって違う）</figcaption>
    </figure>
  )
}

// 1回の記入例（3人分のマス）
export function InningExampleDiagram() {
  const box = (x: number, label: string, children: ReactNode) => (
    <g transform={`translate(${x} 0)`}>
      <text x="45" y="14" textAnchor="middle" fontSize="11" fill="#555">{label}</text>
      <rect x="0" y="20" width="90" height="90" fill="#fff" stroke="#555" />
      <path d="M45 102 L82 65 L45 28 L8 65 Z" fill="none" stroke="#ccc" strokeDasharray="3 3" />
      {children}
    </g>
  )
  return (
    <figure className="space-y-1.5">
      <svg viewBox="0 0 310 120" role="img" aria-label="記入例。1番は遊ゴロで6-3と1アウト、2番は左前安打で二塁打の走者に返されて得点、4番は二塁打で打点2" className="w-full block">
        {box(
          5,
          '1番 遊ゴロ',
          <>
            <text x="14" y="104" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#c00">Ⅰ</text>
            <text x="68" y="104" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#222">6-3</text>
          </>
        )}
        {box(
          110,
          '2番 左前安打→生還',
          <>
            <path d="M45 102 L82 65 L45 28 L8 65 Z" fill="none" stroke="#14664A" strokeWidth="2.5" />
            <text x="74" y="104" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#222">7H</text>
            <text x="80" y="36" textAnchor="middle" fontSize="12" fill="#222">3</text>
            <text x="10" y="36" textAnchor="middle" fontSize="12" fill="#222">4</text>
            <circle cx="45" cy="65" r="8" fill="#14664A" />
          </>
        )}
        {box(
          215,
          '4番 右中間二塁打',
          <>
            <path d="M45 102 L82 65 L45 28" fill="none" stroke="#14664A" strokeWidth="2.5" />
            <text x="74" y="104" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#222">2B</text>
            <text x="20" y="104" textAnchor="middle" fontSize="11" fill="#222">打点2</text>
          </>
        )}
      </svg>
      <figcaption className="text-xs text-center text-[var(--ink-mute)]">
        記入例（略号で書いた場合）。走った線を塁まで引き、本塁まで返ったら真ん中を塗る
      </figcaption>
    </figure>
  )
}
