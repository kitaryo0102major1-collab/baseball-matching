-- 少年野球対応のデータ（docs/score-spec.md「9. 少年野球対応」）。画面はまだない。
--
-- 1. teams: チームの区分（一般／学童／中学／その他）と球数の上限（1日・1週間、低学年の1日・1週間）、警告の余裕
-- 2. players.grade: 学年（任意。1〜6=小学1〜6年、7〜9=中1〜中3）。低学年（4年生以下）の上限を使うかの判定に使う
-- 3. games: 球数の数え方（pitch_count_mode）と、ゲストの試合の球数の上限（チームがないので試合に持つ）
-- 4. plate_appearances: 球数（pitches）と1球ずつの記録（pitch_sequence）。pitching_summaries: 球数（pitches）
-- 5. 保護者向けリンク（team_share_links）: チームごとのトークンのハッシュ・発行日・停止。関数だけで扱う
-- 6. create_guest_game・save_guest_game・import_guest_game を新しい列に合わせる
--
-- 一般公開の制限（学童・中学は試合一覧とスコアボードだけ）は、公開ページの画面と合わせて後のタスクで入れる。

-- ============================================================
-- teams: 区分と球数の上限
-- ============================================================
alter table public.teams
  add column if not exists team_category          text     not null default '一般',
  add column if not exists pitch_limit_day        smallint,              -- null なら警告なし
  add column if not exists pitch_limit_week       smallint,
  add column if not exists pitch_limit_day_lower  smallint,              -- 低学年（4年生以下）
  add column if not exists pitch_limit_week_lower smallint,
  add column if not exists pitch_warn_margin      smallint not null default 10; -- 上限の何球前から警告するか

alter table public.teams drop constraint if exists teams_team_category_check;
alter table public.teams add constraint teams_team_category_check
  check (team_category in ('一般', '学童', '中学', 'その他'));
alter table public.teams drop constraint if exists teams_pitch_limits_check;
alter table public.teams add constraint teams_pitch_limits_check check (
  (pitch_limit_day is null or pitch_limit_day between 0 and 999)
  and (pitch_limit_week is null or pitch_limit_week between 0 and 9999)
  and (pitch_limit_day_lower is null or pitch_limit_day_lower between 0 and 999)
  and (pitch_limit_week_lower is null or pitch_limit_week_lower between 0 and 9999));
alter table public.teams drop constraint if exists teams_pitch_warn_margin_check;
alter table public.teams add constraint teams_pitch_warn_margin_check check (pitch_warn_margin between 0 and 99);

-- 公開ビューに区分だけを末尾で追加（公開ページで一般公開の範囲を決めるため。上限は公開しない）
create or replace view public.team_profiles as
select
  id,
  name,
  logo_url,
  description,
  prefecture,
  area_detail,
  level,
  activity_days,
  activity_times,
  home_ground,
  member_count,
  age_range,
  founded_year,
  league,
  sns_x,
  sns_instagram,
  case when contact_public then contact_email end as contact_email,
  case when contact_public then contact_phone end as contact_phone,
  case when contact_public then contact_other end as contact_other,
  created_at,
  updated_at,
  city,
  travel_range,
  stats_public,
  innings_per_game,
  qualify_pa_rate,
  qualify_ip_rate,
  season_start_month,
  team_category
from public.teams;

revoke all on public.team_profiles from public, anon, authenticated;
grant select on public.team_profiles to anon, authenticated;

-- ============================================================
-- players: 学年（players は管理者だけが読める。player_profiles には出さない）
-- ============================================================
alter table public.players add column if not exists grade smallint;

alter table public.players drop constraint if exists players_grade_check;
alter table public.players add constraint players_grade_check check (grade is null or grade between 1 and 9);

-- ============================================================
-- games: 球数の数え方と、ゲストの試合の上限
-- ============================================================
alter table public.games
  add column if not exists pitch_count_mode  text not null default 'none',
  add column if not exists guest_pitch_limit smallint;                    -- ゲストの試合の1日の上限。null なら警告なし

alter table public.games drop constraint if exists games_pitch_count_mode_check;
alter table public.games add constraint games_pitch_count_mode_check
  check (pitch_count_mode in ('none', 'per_pitch', 'per_pa'));
-- チームの試合はチームの設定を使うので、試合の上限はゲストの試合だけ（取り込むと null にする）
alter table public.games drop constraint if exists games_guest_pitch_limit_check;
alter table public.games add constraint games_guest_pitch_limit_check
  check (guest_pitch_limit is null or (guest_pitch_limit between 0 and 999 and team_id is null));

-- ============================================================
-- 球数: 打席ごと（1球ずつ・打席ごと）と、投手ごとの合計
-- ============================================================
alter table public.plate_appearances
  add column if not exists pitches        smallint,  -- その打席の球数。数えていなければ null
  add column if not exists pitch_sequence text;      -- B=ボール、S=ストライク、F=ファウル、X=打球（例 BSFX）

alter table public.plate_appearances drop constraint if exists plate_appearances_pitches_check;
alter table public.plate_appearances add constraint plate_appearances_pitches_check
  check (pitches is null or pitches between 0 and 99);
alter table public.plate_appearances drop constraint if exists plate_appearances_pitch_sequence_check;
alter table public.plate_appearances add constraint plate_appearances_pitch_sequence_check
  check (pitch_sequence is null or pitch_sequence ~ '^[BSFX]{0,99}$');

alter table public.pitching_summaries add column if not exists pitches smallint; -- null なら数えていない

alter table public.pitching_summaries drop constraint if exists pitching_summaries_pitches_check;
alter table public.pitching_summaries add constraint pitching_summaries_pitches_check
  check (pitches is null or pitches between 0 and 999);

-- ============================================================
-- 保護者向けリンク（チームごと）。API からは直接読み書きできない
-- ============================================================
create table if not exists public.team_share_links (
  team_id    uuid primary key references public.teams(id) on delete cascade,
  token_hash text not null unique,
  issued_at  timestamptz not null default now(),
  disabled   boolean not null default false
);

alter table public.team_share_links enable row level security;
revoke all on public.team_share_links from public, anon, authenticated;

-- 発行・作り直し（管理者だけ）。古いトークンは使えなくなる。平文のトークンを返すのはこの時だけ
create or replace function public.issue_team_share_link(p_team_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if auth.uid() is null or not public.is_team_member(p_team_id) then
    raise exception 'not_team_member' using errcode = '42501';
  end if;

  insert into public.team_share_links (team_id, token_hash, issued_at, disabled)
  values (p_team_id, public.hash_edit_token(v_token), now(), false)
  on conflict (team_id) do update
    set token_hash = excluded.token_hash, issued_at = excluded.issued_at, disabled = false;

  return v_token;
end;
$$;

-- 停止・再開（管理者だけ）。発行していなければ何もしない
create or replace function public.set_team_share_link_disabled(p_team_id uuid, p_disabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_team_member(p_team_id) then
    raise exception 'not_team_member' using errcode = '42501';
  end if;
  update public.team_share_links set disabled = coalesce(p_disabled, true) where team_id = p_team_id;
end;
$$;

-- 発行済みか・停止中か（管理者だけ。発行していなければ行を返さない）
create or replace function public.get_team_share_link(p_team_id uuid)
returns table (issued_at timestamptz, disabled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.issued_at, s.disabled
  from public.team_share_links s
  where s.team_id = p_team_id and public.is_team_member(p_team_id);
$$;

-- 保護者向けリンクでチームの成績を読む（閲覧専用）。トークンが違う・停止中なら null。
-- 選手は表示名だけ（real_name・学年は返さず、低学年かどうかだけ）。確定した試合だけを記録ごと返す。
-- 出場の行の guest_name、相手の打順の名前（opponent_lineup）、ゲストの試合の上限、メモは返さない
create or replace function public.get_shared_team_stats(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with link as (
    select s.team_id
    from public.team_share_links s
    where p_token ~ '^[0-9a-f]{64}$'
      and s.token_hash = public.hash_edit_token(p_token)
      and not s.disabled
  )
  select jsonb_build_object(
    'team', jsonb_build_object(
      'id', t.id,
      'name', t.name,
      'logo_url', t.logo_url,
      'team_category', t.team_category,
      'innings_per_game', t.innings_per_game,
      'qualify_pa_rate', t.qualify_pa_rate,
      'qualify_ip_rate', t.qualify_ip_rate,
      'season_start_month', t.season_start_month,
      'pitch_limit_day', t.pitch_limit_day,
      'pitch_limit_week', t.pitch_limit_week,
      'pitch_limit_day_lower', t.pitch_limit_day_lower,
      'pitch_limit_week_lower', t.pitch_limit_week_lower,
      'pitch_warn_margin', t.pitch_warn_margin),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'team_id', p.team_id,
               'display_name', p.display_name,
               'number', p.number,
               'throws', p.throws,
               'bats', p.bats,
               'positions', p.positions,
               'is_helper', p.is_helper,
               'active', p.active,
               'created_at', p.created_at,
               'lower_grade', coalesce(p.grade <= 4, false))
             order by p.created_at)
      from public.players p
      where p.team_id = t.id), '[]'),
    'games', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'game', to_jsonb(g) - 'opponent_lineup' - 'guest_pitch_limit' - 'guest_team_name',
                 'lineups', coalesce((
                   select jsonb_agg((to_jsonb(l) - 'guest_name') || jsonb_build_object('name', p.display_name)
                                    order by l.created_at)
                   from public.game_lineups l
                   left join public.players p on p.id = l.player_id
                   where l.game_id = g.id), '[]'),
                 'plate_appearances', coalesce((
                   select jsonb_agg(to_jsonb(x) order by x.seq) from public.plate_appearances x where x.game_id = g.id), '[]'),
                 'runner_events', coalesce((
                   select jsonb_agg(to_jsonb(x) order by x.seq, x.created_at) from public.runner_events x where x.game_id = g.id), '[]'),
                 'pitching_summaries', coalesce((
                   select jsonb_agg(to_jsonb(x) order by x.order_no) from public.pitching_summaries x where x.game_id = g.id), '[]'),
                 'pitching_decisions', coalesce((
                   select jsonb_agg(to_jsonb(x)) from public.pitching_decisions x where x.game_id = g.id), '[]'))
               order by g.game_date, g.created_at)
      from public.games g
      where g.team_id = t.id and g.status = '確定'), '[]')
  )
  from link
  join public.teams t on t.id = link.team_id;
$$;

revoke all on function public.issue_team_share_link(uuid) from public;
revoke all on function public.set_team_share_link_disabled(uuid, boolean) from public;
revoke all on function public.get_team_share_link(uuid) from public;
revoke all on function public.get_shared_team_stats(text) from public;

grant execute on function public.issue_team_share_link(uuid) to authenticated;
grant execute on function public.set_team_share_link_disabled(uuid, boolean) to authenticated;
grant execute on function public.get_team_share_link(uuid) to authenticated;
grant execute on function public.get_shared_team_stats(text) to anon, authenticated;

-- ============================================================
-- ゲストの試合の関数: 新しい列を扱う
-- ============================================================

-- create_guest_game: 球数の数え方とゲストの上限も受け取る（20261216000000 の定義に追加）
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
    opponent_innings, status, pitch_count_mode, guest_pitch_limit
  ) values (
    null, r.guest_team_name, coalesce(r.game_date, (now() at time zone 'Asia/Tokyo')::date),
    coalesce(r.game_type, '練習試合'), r.tournament_name, r.opponent_name, r.venue,
    coalesce(r.batting_first, true), coalesce(r.scheduled_innings, 7), coalesce(r.end_reason, '通常'),
    r.forfeit_result, coalesce(r.defense_mode, 'summary'), coalesce(r.lineup_size, 9),
    coalesce(r.use_dh, false), coalesce(r.opponent_innings, '{}'), '入力中',
    coalesce(r.pitch_count_mode, 'none'), r.guest_pitch_limit
  )
  returning id into v_id;

  insert into public.guest_game_secrets (game_id, edit_token_hash, creator_visitor_id)
  values (v_id, public.hash_edit_token(v_token), p_visitor_id);

  return query select v_id, v_token;
end;
$$;

-- save_guest_game: 球数の数え方・ゲストの上限、打席の球数、投手ごとの球数も保存する（20261216000000 の定義に追加）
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
    pitch_count_mode = r.pitch_count_mode,
    guest_pitch_limit = r.guest_pitch_limit,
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
    direction_x, direction_y, rbi, outs_on_play, runners_before, pitches, pitch_sequence)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.seq, x.inning, x.is_offense, x.batter_lineup_id,
         x.opponent_batting_slot, x.pitcher_lineup_id, x.opp_pitcher_throws, x.result, x.fielders, x.direction_pos,
         x.direction_x, x.direction_y, coalesce(x.rbi, 0), coalesce(x.outs_on_play, 0), coalesce(x.runners_before, 0),
         x.pitches, x.pitch_sequence
  from jsonb_populate_recordset(null::public.plate_appearances, coalesce(p_plate_appearances, '[]')) x;

  insert into public.runner_events (id, game_id, plate_appearance_id, seq, inning, is_offense,
    runner_lineup_id, opponent_slot, from_base, to_base, reason, earned, error_position)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.plate_appearance_id, x.seq, x.inning, x.is_offense,
         x.runner_lineup_id, x.opponent_slot, x.from_base, x.to_base, x.reason, x.earned, x.error_position
  from jsonb_populate_recordset(null::public.runner_events, coalesce(p_runner_events, '[]')) x;

  insert into public.pitching_summaries (id, game_id, lineup_id, order_no, outs, bf, h, r, er, bb, hbp, so, hr, pitches)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.lineup_id, coalesce(x.order_no, 1),
         coalesce(x.outs, 0), coalesce(x.bf, 0), coalesce(x.h, 0), coalesce(x.r, 0), coalesce(x.er, 0),
         coalesce(x.bb, 0), coalesce(x.hbp, 0), coalesce(x.so, 0), coalesce(x.hr, 0), x.pitches
  from jsonb_populate_recordset(null::public.pitching_summaries, coalesce(p_pitching_summaries, '[]')) x;

  insert into public.pitching_decisions (id, game_id, lineup_id, decision)
  select coalesce(x.id, gen_random_uuid()), p_game_id, x.lineup_id, x.decision
  from jsonb_populate_recordset(null::public.pitching_decisions, coalesce(p_pitching_decisions, '[]')) x;

  return query select g.updated_at, v_conflict from public.games g where g.id = p_game_id;
end;
$$;

-- import_guest_game: 取り込んだら試合の上限（guest_pitch_limit）は外し、チームの設定を使う。
-- 球数の数え方・打席と投手の球数はそのまま残る（20261127000000 の定義に追加）
create or replace function public.import_guest_game(
  p_game_id uuid,
  p_token text,
  p_team_id uuid,
  p_player_map jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_missing int;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if not public.is_team_member(p_team_id) then
    raise exception 'not_team_member' using errcode = '42501';
  end if;
  if not public.check_guest_game_token(p_game_id, p_token) then
    raise exception 'invalid_edit_token' using errcode = '42501';
  end if;

  perform 1 from public.games where id = p_game_id for update;

  select count(*) into v_missing
  from public.game_lineups l
  where l.game_id = p_game_id
    and not exists (
      select 1 from public.players p
      where p.team_id = p_team_id
        and p.id::text = coalesce(p_player_map, '{}'::jsonb) ->> l.id::text
    );

  if v_missing > 0 then
    raise exception 'unmapped_lineups' using errcode = 'P0001',
      hint = 'すべての出場選手を名簿の選手に対応づけてください';
  end if;

  update public.games set team_id = p_team_id, guest_pitch_limit = null where id = p_game_id;

  update public.game_lineups l
  set player_id = (p_player_map ->> l.id::text)::uuid
  where l.game_id = p_game_id;

  -- 取り込んだ試合はチームの権限で編集する。トークンは使えなくする
  delete from public.guest_game_secrets where game_id = p_game_id;
end;
$$;
