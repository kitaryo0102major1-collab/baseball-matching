// 入力した1打席を、保存する行（plate_appearances 1行と runner_events）にする。攻撃・守備（相手も1打席ずつ）共通
import type { Throws } from '../types'
import type { GameState } from './state'
import { basesMask } from './state'
import type { Move, PaResult, PlateAppearance, RunnerEvent } from './types'

export interface PlateInput {
  result: PaResult
  moves: Move[]
  rbi: number
  fielders: string | null
  direction: { pos: number; x: number; y: number } | null
  // 攻撃のときだけ（守備のときは null）
  oppPitcherThrows: Throws | null
}

const MOVE_ORDER: Record<string, number> = { '3': 0, '2': 1, '1': 2, B: 3 }

export function buildPlateRecord(
  state: GameState,
  input: PlateInput,
  newId: () => string
): { pa: PlateAppearance; events: RunnerEvent[] } {
  const offense = state.isOffense
  if (offense ? !state.batter : !state.opponentSlot || !state.pitcher) throw new Error('no_batter_or_pitcher')
  const pa: PlateAppearance = {
    id: newId(),
    seq: state.nextSeq,
    inning: state.inning,
    is_offense: offense,
    batter_lineup_id: offense ? state.batter!.id : null,
    opponent_batting_slot: offense ? null : state.opponentSlot,
    pitcher_lineup_id: offense ? null : state.pitcher!.id,
    opp_pitcher_throws: offense ? input.oppPitcherThrows : null,
    result: input.result,
    fielders: input.fielders,
    direction_pos: input.direction?.pos ?? null,
    direction_x: input.direction?.x ?? null,
    direction_y: input.direction?.y ?? null,
    rbi: Math.max(0, Math.min(4, input.rbi)),
    outs_on_play: input.moves.filter((m) => m.to === 'OUT').length,
    runners_before: basesMask(state.bases),
  }
  // 先の塁の走者から順に記録する（同じ打席の行はまとめて1つのプレーとして読む）
  const moves = [...input.moves].sort((a, b) => MOVE_ORDER[a.from] - MOVE_ORDER[b.from])
  const events: RunnerEvent[] = moves.map((m, i) => ({
    id: newId(),
    plate_appearance_id: pa.id,
    seq: state.nextEventSeq + i,
    inning: state.inning,
    is_offense: offense,
    runner_lineup_id: offense ? (m.from === 'B' ? state.batter!.id : state.bases[m.from]?.lineupId ?? null) : null,
    opponent_slot: offense ? null : m.from === 'B' ? state.opponentSlot : state.bases[m.from]?.opponentSlot ?? null,
    from_base: m.from,
    to_base: m.to,
    reason: m.reason,
    // 自責点かどうかは守備の回の得点だけ（DB の check 制約も同じ）
    earned: !offense && m.to === 'H' ? m.earned !== false : null,
    // 打席での失策は plate_appearances.fielders に入れる
    error_position: null,
  }))
  return { pa, events }
}

// 攻撃の打席でも同じ関数を使う（テストなどで使っている名前）
export const buildOffenseRecord = buildPlateRecord
