-- 試合のメモ（games.memo）をチームの管理者だけが読めるようにする。
--
-- games は成績を公開しているチーム（stats_public）なら誰でも select できる（can_view_game）ため、
-- メモを games に置いたままだと、公開ページでは出していなくても API から読めてしまう。
-- メモは管理者だけが読み書きできる game_memos に移し、games.memo は消す。
-- ゲストの試合には管理者がいないのでメモは扱わない（create_guest_game・save_guest_game は memo を受け取らない）。
-- 既存のメモはゲストの試合の分も game_memos に移す（チームに取り込まれたら、そのチームの管理者が読める）。

create table if not exists public.game_memos (
  game_id    uuid primary key references public.games(id) on delete cascade,
  memo       text not null check (char_length(memo) between 1 and 1000),
  updated_at timestamptz not null default now()
);

drop trigger if exists game_memos_set_updated_at on public.game_memos;
create trigger game_memos_set_updated_at
  before update on public.game_memos
  for each row execute function public.set_updated_at();

-- 既存のメモを移す（空のメモは移さない）
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'games' and column_name = 'memo'
  ) then
    insert into public.game_memos (game_id, memo)
    select id, memo from public.games where memo is not null and char_length(memo) > 0
    on conflict (game_id) do nothing;
  end if;
end;
$$;

alter table public.game_memos enable row level security;

-- 読み書きともチームの管理者だけ（can_edit_game はチームの試合でそのチームの管理者か。ゲストの試合は false）
drop policy if exists "members can read game memos" on public.game_memos;
create policy "members can read game memos"
  on public.game_memos for select to authenticated
  using (public.can_edit_game(game_id));

drop policy if exists "members can insert game memos" on public.game_memos;
create policy "members can insert game memos"
  on public.game_memos for insert to authenticated
  with check (public.can_edit_game(game_id));

drop policy if exists "members can update game memos" on public.game_memos;
create policy "members can update game memos"
  on public.game_memos for update to authenticated
  using (public.can_edit_game(game_id))
  with check (public.can_edit_game(game_id));

drop policy if exists "members can delete game memos" on public.game_memos;
create policy "members can delete game memos"
  on public.game_memos for delete to authenticated
  using (public.can_edit_game(game_id));

-- anon には権限を付けない（未ログインでは読めない）
revoke all on public.game_memos from public, anon, authenticated;
grant select, insert, update, delete on public.game_memos to authenticated;

-- create_guest_game: memo を受け取らない
create or replace function public.create_guest_game(p_visitor_id text, p_game jsonb)
returns table (game_id uuid, edit_token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today_start timestamptz := ((now() at time zone 'Asia/Tokyo')::date)::timestamp at time zone 'Asia/Tokyo';
  v_count int;
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_id uuid;
  r public.games;
begin
  if p_visitor_id is null or p_visitor_id !~ '^[0-9a-f-]{36}$' then
    raise exception 'invalid_visitor_id' using errcode = '22023';
  end if;

  -- 同じ端末の同時作成で上限を超えないように
  perform pg_advisory_xact_lock(hashtext('create_guest_game:' || p_visitor_id));

  select count(*) into v_count
  from public.guest_game_secrets
  where creator_visitor_id = p_visitor_id and created_at >= v_today_start;

  if v_count >= 10 then
    raise exception 'guest_game_daily_limit' using errcode = 'P0001',
      hint = '同じ端末から作成できる試合は1日10試合までです';
  end if;

  r := jsonb_populate_record(null::public.games, coalesce(p_game, '{}'::jsonb));

  insert into public.games (
    team_id, guest_team_name, game_date, game_type, tournament_name, opponent_name, venue,
    batting_first, scheduled_innings, end_reason, forfeit_result, defense_mode, lineup_size, use_dh,
    opponent_innings, status
  ) values (
    null, r.guest_team_name, coalesce(r.game_date, (now() at time zone 'Asia/Tokyo')::date),
    coalesce(r.game_type, '練習試合'), r.tournament_name, r.opponent_name, r.venue,
    coalesce(r.batting_first, true), coalesce(r.scheduled_innings, 7), coalesce(r.end_reason, '通常'),
    r.forfeit_result, coalesce(r.defense_mode, 'summary'), coalesce(r.lineup_size, 9),
    coalesce(r.use_dh, false), coalesce(r.opponent_innings, '{}'), '入力中'
  )
  returning id into v_id;

  insert into public.guest_game_secrets (game_id, edit_token_hash, creator_visitor_id)
  values (v_id, public.hash_edit_token(v_token), p_visitor_id);

  return query select v_id, v_token;
end;
$$;

-- save_guest_game: memo を保存しない（20261204000000 の定義から memo だけ外す）
create or replace function public.save_guest_game(
  p_game_id uuid,
  p_token text,
  p_game jsonb,
  p_lineups jsonb default '[]',
  p_plate_appearances jsonb default '[]',
  p_runner_events jsonb default '[]',
  p_pitching_summaries jsonb default '[]',
  p_pitching_decisions jsonb default '[]',
  p_expected_updated_at timestamptz default null
)
returns table (updated_at timestamptz, conflict boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  cur public.games;
  r public.games;
  v_conflict boolean;
begin
  if not public.check_guest_game_token(p_game_id, p_token) then
    raise exception 'invalid_edit_token' using errcode = '42501';
  end if;

  if jsonb_array_length(coalesce(p_lineups, '[]')) > 80
     or jsonb_array_length(coalesce(p_plate_appearances, '[]')) > 400
     or jsonb_array_length(coalesce(p_runner_events, '[]')) > 1200
     or jsonb_array_length(coalesce(p_pitching_summaries, '[]')) > 30
     or jsonb_array_length(coalesce(p_pitching_decisions, '[]')) > 30 then
    raise exception 'guest_game_too_large' using errcode = '22023';
  end if;

  select * into cur from public.games where id = p_game_id for update;
  v_conflict := p_expected_updated_at is not null and cur.updated_at <> p_expected_updated_at;

  -- 送られてこない項目は今の値を残す。id・チーム・作成日時は変えさせない
  r := jsonb_populate_record(cur, coalesce(p_game, '{}'::jsonb) - 'id' - 'team_id' - 'opponent_team_id'
                                  - 'source_post_id' - 'created_at' - 'updated_at');

  update public.games g set
    guest_team_name = r.guest_team_name,
    game_date = r.game_date,
    game_type = r.game_type,
    tournament_name = r.tournament_name,
    opponent_name = r.opponent_name,
    venue = r.venue,
    batting_first = r.batting_first,
    scheduled_innings = r.scheduled_innings,
    end_reason = r.end_reason,
    forfeit_result = r.forfeit_result,
    defense_mode = r.defense_mode,
    lineup_size = r.lineup_size,
    use_dh = r.use_dh,
    opponent_innings = r.opponent_innings,
    opponent_lineup = r.opponent_lineup,
    status = r.status,
    updated_at = now()
  where g.id = p_game_id;

  delete from public.runner_events where game_id = p_game_id;
  delete from public.pitching_decisions where game_id = p_game_id;
  delete from public.pitching_summaries where game_id = p_game_id;
  delete from public.plate_appearances where game_id = p_game_id;
  delete from public.game_lineups where game_id = p_game_id;

  insert into public.game_lineups (id, game_id, player_id, guest_name, guest_bats, guest_throws,
                                   batting_slot, position, entry_type, entered_at, created_at)
  select coalesce(x.id, gen_random_uuid()), p_game_id, null, x.guest_name, x.guest_bats, x.guest_throws,
         x.batting_slot, x.position, coalesce(x.entry_type, '先発'), x.entered_at, coalesce(x.created_at, now())
  from jsonb_populate_recordset(null::public.game_lineups, coalesce(p_lineups, '[]')) x;

  insert into public.plate_appearances (id, game_id, seq, inning, is_offense, batter_lineup_id,
    opponent_batting_slot, pitcher_lineup_id, opp_pitcher_throws, result, fielders, direction_pos,
    direction_x, direction_y, rbi, outs_on_play, runners_before)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.seq, x.inning, x.is_offense, x.batter_lineup_id,
         x.opponent_batting_slot, x.pitcher_lineup_id, x.opp_pitcher_throws, x.result, x.fielders, x.direction_pos,
         x.direction_x, x.direction_y, coalesce(x.rbi, 0), coalesce(x.outs_on_play, 0), coalesce(x.runners_before, 0)
  from jsonb_populate_recordset(null::public.plate_appearances, coalesce(p_plate_appearances, '[]')) x;

  insert into public.runner_events (id, game_id, plate_appearance_id, seq, inning, is_offense,
    runner_lineup_id, opponent_slot, from_base, to_base, reason, earned, error_position)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.plate_appearance_id, x.seq, x.inning, x.is_offense,
         x.runner_lineup_id, x.opponent_slot, x.from_base, x.to_base, x.reason, x.earned, x.error_position
  from jsonb_populate_recordset(null::public.runner_events, coalesce(p_runner_events, '[]')) x;

  insert into public.pitching_summaries (id, game_id, lineup_id, order_no, outs, bf, h, r, er, bb, hbp, so, hr)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.lineup_id, coalesce(x.order_no, 1),
         coalesce(x.outs, 0), coalesce(x.bf, 0), coalesce(x.h, 0), coalesce(x.r, 0), coalesce(x.er, 0),
         coalesce(x.bb, 0), coalesce(x.hbp, 0), coalesce(x.so, 0), coalesce(x.hr, 0)
  from jsonb_populate_recordset(null::public.pitching_summaries, coalesce(p_pitching_summaries, '[]')) x;

  insert into public.pitching_decisions (id, game_id, lineup_id, decision)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.lineup_id, x.decision
  from jsonb_populate_recordset(null::public.pitching_decisions, coalesce(p_pitching_decisions, '[]')) x;

  return query select g.updated_at, v_conflict from public.games g where g.id = p_game_id;
end;
$$;

-- 関数を memo なしにしてから列を消す
alter table public.games drop column if exists memo;
