'use client'

import { useState } from 'react'
import {
  computeTool,
  parseInnings,
  TOOL_EXAMPLES,
  TOOL_FIELDS,
  type EraInnings,
  type FieldKey,
  type StatToolId,
} from '@/lib/statTools'

interface Props {
  id: StatToolId
  // 結果の見出し（「打率」など）
  name: string
}

// 成績の計算ツールの入力と結果（/tools/*）。入力するたびにその場で計算する
export default function StatCalculator({ id, name }: Props) {
  const fields = TOOL_FIELDS[id]
  const [values, setValues] = useState<Partial<Record<FieldKey, string>>>({})
  const [eraInnings, setEraInnings] = useState<EraInnings>(7)
  const result = computeTool(id, values, eraInnings)
  const set = (key: FieldKey, v: string) => setValues((prev) => ({ ...prev, [key]: v }))

  // 投球回の端数ボタン: 入っている整数の部分はそのままで、端数だけ替える
  const setFraction = (rest: 0 | 1 | 2) => {
    const parsed = parseInnings(values.ip ?? '')
    const whole = parsed && 'outs' in parsed ? Math.floor(parsed.outs / 3) : Number((values.ip ?? '').normalize('NFKC').match(/^\d+/)?.[0] ?? 0)
    set('ip', rest === 0 ? `${whole}` : `${whole}回${rest}/3`)
  }
  const ipOuts = (() => {
    const p = parseInnings(values.ip ?? '')
    return p && 'outs' in p ? p.outs : null
  })()

  return (
    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 space-y-4">
      {id === 'era' && (
        <div>
          <p className="text-xs font-bold text-[var(--ink-sub)] mb-1.5">1試合のイニング数</p>
          <div className="grid grid-cols-2 gap-1 bg-[var(--bg)] rounded-xl p-1" role="radiogroup" aria-label="1試合のイニング数">
            {([7, 9] as const).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={eraInnings === n}
                onClick={() => setEraInnings(n)}
                className={`py-2.5 rounded-lg text-sm font-bold transition-colors ${
                  eraInnings === n ? 'bg-[var(--green)] text-white' : 'text-[var(--ink-sub)]'
                }`}
              >
                {n}回で換算
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        {fields.map((f) => {
          const inputId = `tool-${f.key}`
          const isIp = f.key === 'ip'
          return (
            <div key={f.key} className={isIp ? 'col-span-2' : ''}>
              <label htmlFor={inputId} className="block text-sm font-bold text-[var(--ink)] mb-1">
                {f.label}
                {f.optional && <span className="ml-1 text-[11px] font-normal text-[var(--ink-mute)]">空欄は0</span>}
              </label>
              <input
                id={inputId}
                type="text"
                inputMode={isIp ? 'decimal' : 'numeric'}
                pattern={isIp ? undefined : '[0-9]*'}
                autoComplete="off"
                enterKeyHint="next"
                placeholder={isIp ? '例: 5回1/3' : '0'}
                value={values[f.key] ?? ''}
                onChange={(e) => set(f.key, e.target.value)}
                aria-describedby={f.hint ? `${inputId}-hint` : undefined}
                className="w-full h-12 px-3 rounded-xl border border-[var(--line)] bg-white text-base text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green)]/20"
              />
              {isIp && (
                <div className="flex gap-1.5 mt-2" aria-label="端数">
                  {([0, 1, 2] as const).map((rest) => (
                    <button
                      key={rest}
                      type="button"
                      onClick={() => setFraction(rest)}
                      className={`flex-1 py-2 rounded-lg border text-sm font-bold ${
                        ipOuts !== null && ipOuts % 3 === rest && (values.ip ?? '') !== ''
                          ? 'border-[var(--green)] bg-[var(--green-bg)] text-[var(--green)]'
                          : 'border-[var(--line)] text-[var(--ink-sub)]'
                      }`}
                    >
                      {rest === 0 ? '端数なし' : `＋${rest}/3`}
                    </button>
                  ))}
                </div>
              )}
              {f.hint && (
                <p id={`${inputId}-hint`} className="text-[11px] text-[var(--ink-mute)] mt-1 leading-snug">
                  {f.hint}
                </p>
              )}
            </div>
          )
        })}
      </div>

      <div
        className="rounded-xl bg-[var(--green-bg)] border border-[var(--green)]/20 px-4 py-3 min-h-[92px]"
        aria-live="polite"
      >
        {result.kind === 'ok' ? (
          <>
            <p className="text-xs font-bold text-[var(--green)]">
              {name}
              {id === 'era' && `（${eraInnings}回換算）`}
            </p>
            <p className="text-4xl font-black text-[var(--ink)] tabular-nums leading-tight mt-0.5">{result.text}</p>
            {result.value === null ? (
              <p className="text-xs text-[var(--ink-sub)] mt-1">分母が0なので計算できません</p>
            ) : (
              <ul className="mt-1.5 space-y-0.5">
                {result.steps.map((s) => (
                  <li key={s} className="text-xs text-[var(--ink-sub)] tabular-nums break-words">
                    {s}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : result.kind === 'error' ? (
          <p className="text-sm font-bold text-[var(--clay)] py-2">{result.message}</p>
        ) : (
          <p className="text-sm text-[var(--ink-sub)] py-2">数字を入れると、その場で{name}を計算します</p>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setValues(TOOL_EXAMPLES[id])}
          className="flex-1 py-2.5 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink-sub)]"
        >
          計算例を入れる
        </button>
        <button
          type="button"
          onClick={() => setValues({})}
          className="flex-1 py-2.5 rounded-xl border border-[var(--line)] text-sm font-bold text-[var(--ink-sub)]"
        >
          クリア
        </button>
      </div>
    </div>
  )
}
