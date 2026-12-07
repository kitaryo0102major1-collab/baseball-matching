'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { clearDraft, hasPendingDraft } from '@/lib/gameRecords'
import { gameDateLabel } from '@/lib/games'
import { listImportableGames, normalizeName, type ImportableGame } from '@/lib/guestImport'
import { removeGuestGame } from '@/lib/guestGames'
import { fetchScoreGame } from '@/lib/useGuestGame'
import type { Player } from '@/lib/types'
import { GameStatusBadge } from './GameInfoSummary'

interface Props {
  team: { id: string; name: string; statsPublic: boolean }
  players: Player[]
}

// 打順の1人分（同じ名前の出場の行はまとめて同じ選手に対応づける）
interface Person {
  key: string
  name: string
  lineupIds: string[]
  bats: string | null
  throws: string | null
}

// 名簿から選ぶ（選手の id）／名簿に新しく追加／助っ人として名簿に追加
type Choice = { kind: 'existing'; playerId: string } | { kind: 'new' } | { kind: 'helper' }

interface GamePlan {
  game: ImportableGame
  people: Person[]
}

type Result = { game: ImportableGame; ok: true } | { game: ImportableGame; ok: false; message: string }

type Phase =
  | { step: 'loading' }
  | { step: 'error' }
  | { step: 'select'; games: ImportableGame[] }
  | { step: 'map'; plans: GamePlan[] }
  | { step: 'running'; done: number; total: number }
  | { step: 'done'; results: Result[] }

const CARD = 'bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4'

function gameTitle(g: ImportableGame) {
  return `${g.guest_team_name || '自チーム'} vs ${g.opponent_name ?? ''}`
}

function GameSummary({ game }: { game: ImportableGame }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[var(--ink-mute)]">
          {game.game_date ? `${game.game_date.slice(0, 4)}年 ${gameDateLabel(game.game_date)}` : ''}
        </span>
        {game.status && <GameStatusBadge status={game.status} />}
      </div>
      <div className="flex items-center justify-between gap-3 mt-1">
        <p className="text-sm font-bold text-[var(--ink)] min-w-0 break-words">
          {game.guest_team_name || '自チーム'} <span className="text-[var(--ink-mute)] font-normal">vs</span> {game.opponent_name}
        </p>
        <p className="text-lg font-black text-[var(--ink)] shrink-0 tabular-nums">
          {game.our_runs ?? 0} - {game.opponent_runs ?? 0}
        </p>
      </div>
    </>
  )
}

function importErrorMessage(message: string) {
  if (message.includes('invalid_edit_token')) return '編集用のトークンが使えません（ほかの端末で取り込まれたか、削除された可能性があります）。'
  if (message.includes('unmapped_lineups')) return '名簿に対応づけられていない選手がいます。'
  if (message.includes('not_team_member')) return 'このチームの管理者ではないため取り込めません。'
  return '通信に失敗しました。もう一度お試しください。'
}

export default function GuestGameImporter({ team, players }: Props) {
  const [phase, setPhase] = useState<Phase>({ step: 'loading' })
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // 試合ごと・人ごとの選択（キーは「試合ID:名前」）
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [mapError, setMapError] = useState(false)

  useEffect(() => {
    let cancelled = false
    listImportableGames()
      .then((games) => {
        if (cancelled) return
        setPhase({ step: 'select', games })
        // 送信待ちのない試合は最初から選んでおく
        setSelected(new Set(games.filter((g) => !g.pending).map((g) => g.id)))
      })
      .catch(() => {
        if (!cancelled) setPhase({ step: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // 同じ名前（表示名・本名）の選手。在籍中を先にする
  function matchPlayer(name: string) {
    const n = normalizeName(name)
    const found = players.filter(
      (p) => normalizeName(p.display_name) === n || (p.real_name && normalizeName(p.real_name) === n)
    )
    return found.find((p) => p.active) ?? found[0] ?? null
  }

  async function goToMapping(games: ImportableGame[]) {
    setMapError(false)
    setPhase({ step: 'loading' })
    try {
      const plans: GamePlan[] = []
      const initial: Record<string, Choice> = {}
      for (const game of games) {
        const data = await fetchScoreGame(game.id)
        if (!data) throw new Error('not found')
        const lineups = data.lineups as { id: string; guest_name: string | null; guest_bats: string | null; guest_throws: string | null }[]
        const people = new Map<string, Person>()
        for (const l of lineups) {
          const name = (l.guest_name ?? '').trim()
          const key = normalizeName(name)
          const person = people.get(key)
          if (person) person.lineupIds.push(l.id)
          else people.set(key, { key, name, lineupIds: [l.id], bats: l.guest_bats, throws: l.guest_throws })
        }
        for (const p of people.values()) {
          const match = matchPlayer(p.name)
          initial[`${game.id}:${p.key}`] = match ? { kind: 'existing', playerId: match.id } : { kind: 'new' }
        }
        plans.push({ game, people: [...people.values()] })
      }
      setChoices(initial)
      setPhase({ step: 'map', plans })
    } catch {
      setMapError(true)
      setPhase({ step: 'select', games })
    }
  }

  async function runImport(plans: GamePlan[]) {
    const supabase = createClient()
    const results: Result[] = []
    // 同じ名前を「新しく追加」にした選手は、複数の試合でも1人だけ名簿に追加する
    const created = new Map<string, string>()
    setPhase({ step: 'running', done: 0, total: plans.length })

    for (const [i, plan] of plans.entries()) {
      const { game } = plan
      // この試合のために名簿に追加した選手（取り込みに失敗したら消す）
      const addedHere: { key: string; id: string }[] = []
      try {
        if (hasPendingDraft(game.id)) throw new Error('pending')
        // 名簿に選手を追加する前に、トークンがまだ使えるかを確かめる
        const { data: tokenOk, error: tokenError } = await supabase.rpc('check_guest_game_token', {
          p_game_id: game.id,
          p_token: game.token,
        })
        if (tokenError) throw new Error(tokenError.message)
        if (!tokenOk) throw new Error('invalid_edit_token')

        const map: Record<string, string> = {}
        for (const person of plan.people) {
          const choice = choices[`${game.id}:${person.key}`]
          let playerId: string
          if (choice.kind === 'existing') {
            playerId = choice.playerId
          } else {
            const createdKey = `${choice.kind}:${person.key}`
            const existing = created.get(createdKey)
            if (existing) {
              playerId = existing
            } else {
              const { data, error } = await supabase
                .from('players')
                .insert({
                  team_id: team.id,
                  display_name: person.name,
                  is_helper: choice.kind === 'helper',
                  bats: person.bats,
                  throws: person.throws,
                })
                .select('id')
                .single()
              if (error || !data) throw new Error('player_insert_failed')
              playerId = data.id
              created.set(createdKey, playerId)
              addedHere.push({ key: createdKey, id: playerId })
            }
          }
          for (const id of person.lineupIds) map[id] = playerId
        }

        const { error } = await supabase.rpc('import_guest_game', {
          p_game_id: game.id,
          p_token: game.token,
          p_team_id: team.id,
          p_player_map: map,
        })
        if (error) throw new Error(error.message)

        // 取り込んだ試合はチームの権限で編集するので、端末のトークンと記録は消す
        removeGuestGame(game.id)
        clearDraft(game.id)
        results.push({ game, ok: true })
      } catch (e) {
        // 取り込めなかった試合のためだけに追加した選手は、名簿に残さない（まだ試合に出ていないので消せる）
        if (addedHere.length > 0) {
          await supabase
            .from('players')
            .delete()
            .in(
              'id',
              addedHere.map((a) => a.id)
            )
          for (const a of addedHere) created.delete(a.key)
        }
        const message = e instanceof Error ? e.message : ''
        results.push({
          game,
          ok: false,
          message:
            message === 'pending'
              ? '送信待ちの記録があります。電波のある所で試合を開き、送信が終わってから取り込んでください。'
              : message === 'player_insert_failed'
                ? '名簿に選手を追加できませんでした。'
                : importErrorMessage(message),
        })
      }
      setPhase({ step: 'running', done: i + 1, total: plans.length })
    }
    setPhase({ step: 'done', results })
  }

  if (phase.step === 'loading') return <div className="text-center py-10 text-sm text-[var(--ink-mute)]">読み込み中...</div>

  if (phase.step === 'error') {
    return <p className="text-sm text-[#A3462B] text-center py-6">この端末の試合を読み込めませんでした。通信状態を確認して、ページを開き直してください。</p>
  }

  if (phase.step === 'select') {
    const { games } = phase
    if (games.length === 0) {
      return (
        <section className={`${CARD} text-center space-y-3`}>
          <p className="text-sm text-[var(--ink-sub)]">この端末に、取り込める試合はありません。</p>
          <p className="text-xs text-[var(--ink-mute)]">
            ゲストで記録した試合は、記録した端末か、編集用リンクで開いた端末から取り込めます。
          </p>
        </section>
      )
    }
    const chosen = games.filter((g) => selected.has(g.id))
    return (
      <div className="space-y-4">
        <p className="text-sm text-[var(--ink-sub)]">取り込む試合を選んでください。</p>
        {mapError && <p className="text-sm text-[#A3462B]">試合の内容を読み込めませんでした。通信状態を確認して、もう一度お試しください。</p>}
        <ul className="space-y-3">
          {games.map((g) => (
            <li key={g.id} className={CARD}>
              <label className={`flex items-start gap-3 ${g.pending ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  className="mt-1 w-5 h-5 accent-[var(--green)] shrink-0"
                  checked={selected.has(g.id)}
                  disabled={g.pending}
                  onChange={(e) => {
                    const next = new Set(selected)
                    if (e.target.checked) next.add(g.id)
                    else next.delete(g.id)
                    setSelected(next)
                  }}
                />
                <span className="flex-1 min-w-0">
                  <GameSummary game={g} />
                </span>
              </label>
              {g.pending && (
                <p className="text-xs text-[#A3462B] mt-2">
                  送信待ちの記録があるため、まだ取り込めません。電波のある所で
                  <Link href={`/scores/${g.id}`} className="underline mx-0.5">
                    試合を開き
                  </Link>
                  、送信が終わってから取り込んでください。
                </p>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={chosen.length === 0}
          onClick={() => goToMapping(chosen)}
          className="w-full bg-[var(--green)] text-white font-bold py-3.5 rounded-xl text-base hover:opacity-90 disabled:opacity-40 transition-opacity"
        >
          次へ（選手を名簿に対応づける）
        </button>
      </div>
    )
  }

  if (phase.step === 'map') {
    const { plans } = phase
    return (
      <div className="space-y-4">
        <p className="text-sm text-[var(--ink-sub)]">
          打順の名前を、{team.name}の名簿の選手に対応づけます。同じ名前の選手がいれば、その選手を選んであります。相手チームの選手は対応づけ不要です。
        </p>
        {plans.map(({ game, people }) => (
          <section key={game.id} className={`${CARD} space-y-3`}>
            <GameSummary game={game} />
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {people.map((person) => {
                const key = `${game.id}:${person.key}`
                const choice = choices[key]
                const value = choice.kind === 'existing' ? choice.playerId : choice.kind
                return (
                  <li key={person.key} className="py-2.5 space-y-1.5">
                    <p className="text-sm font-bold text-[var(--ink)] break-words">{person.name}</p>
                    <select
                      aria-label={`${person.name}の対応づけ`}
                      value={value}
                      onChange={(e) => {
                        const v = e.target.value
                        setChoices({
                          ...choices,
                          [key]: v === 'new' || v === 'helper' ? { kind: v } : { kind: 'existing', playerId: v },
                        })
                      }}
                      className="w-full border border-[var(--line)] rounded-lg px-3 py-2.5 text-sm bg-[var(--surface)] text-[var(--ink)]"
                    >
                      <option value="new">名簿に新しく追加</option>
                      <option value="helper">助っ人として名簿に追加</option>
                      {players.length > 0 && (
                        <optgroup label="名簿から選ぶ">
                          {players.map((p) => (
                            <option key={p.id} value={p.id}>
                              {[p.number ? `#${p.number}` : null, p.display_name, p.is_helper ? '（助っ人）' : null, p.active ? null : '（退団）']
                                .filter(Boolean)
                                .join(' ')}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        {!team.statsPublic && (
          <p className="text-sm text-[#A3462B] bg-[#FBEDE8] border border-[#EBC9BC] rounded-xl p-3">
            取り込むと、この試合の閲覧用リンク（/scores/[id]）はチームの管理者以外見られなくなります
          </p>
        )}

        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button
            type="button"
            onClick={() => setPhase({ step: 'select', games: plans.map((p) => p.game) })}
            className="border border-[var(--line)] text-[var(--ink-sub)] font-bold py-3 rounded-xl text-sm"
          >
            戻る
          </button>
          <button
            type="button"
            onClick={() => runImport(plans)}
            className="bg-[var(--green)] text-white font-bold py-3 rounded-xl text-sm hover:opacity-90 transition-opacity"
          >
            {plans.length}試合を{team.name}に取り込む
          </button>
        </div>
      </div>
    )
  }

  if (phase.step === 'running') {
    return (
      <p className="text-center py-10 text-sm text-[var(--ink-sub)]" role="status">
        取り込み中...（{phase.done} / {phase.total}）
      </p>
    )
  }

  const succeeded = phase.results.filter((r) => r.ok)
  const failed = phase.results.filter((r): r is Extract<Result, { ok: false }> => !r.ok)
  return (
    <div className="space-y-4">
      {succeeded.length > 0 && (
        <section className={`${CARD} space-y-2`}>
          <h2 className="text-base font-bold text-[var(--green)]">{succeeded.length}試合を取り込みました</h2>
          <ul className="text-sm text-[var(--ink-sub)] space-y-1">
            {succeeded.map((r) => (
              <li key={r.game.id}>
                {r.game.game_date ? gameDateLabel(r.game.game_date) : ''} {gameTitle(r.game)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {failed.length > 0 && (
        <section className="bg-[#FBEDE8] border border-[#EBC9BC] rounded-2xl p-4 space-y-2">
          <h2 className="text-base font-bold text-[#A3462B]">{failed.length}試合は取り込めませんでした</h2>
          <ul className="text-sm text-[#A3462B] space-y-2">
            {failed.map((r) => (
              <li key={r.game.id}>
                <span className="font-bold">
                  {r.game.game_date ? gameDateLabel(r.game.game_date) : ''} {gameTitle(r.game)}
                </span>
                <br />
                {r.message}
              </li>
            ))}
          </ul>
          <p className="text-xs text-[#A3462B]">取り込めなかった試合は、この画面を開き直すともう一度選べます。</p>
        </section>
      )}
      <Link
        href="/mypage/games"
        className="block text-center bg-[var(--green)] text-white font-bold py-3.5 rounded-xl text-base hover:opacity-90 transition-opacity"
      >
        試合一覧へ
      </Link>
    </div>
  )
}
