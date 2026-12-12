-- 成績の公開（/teams/[id]/games・stats・players）に合わせて、チームの試合の出場行に guest_name を残さない。
--
-- ゲストの試合をチームに取り込むと（import_guest_game）、game_lineups.player_id が付くが、
-- ゲストのときに入力した名前（guest_name。本名のこともある）はそのまま残っていた。
-- 成績を公開しているチームの試合は誰でも game_lineups を読める（can_view_game）ので、
-- 取り込んだ試合では、名簿の表示名とは別にこの名前まで API や /scores/[id]（get_score_game）から見えてしまう。
-- チームの試合では選手名は名簿（表示名）から出すので、guest_name は使わない。player_id が付いた行では消す。

create or replace function public.clear_lineup_guest_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.player_id is not null then
    new.guest_name := null;
  end if;
  return new;
end;
$$;

drop trigger if exists game_lineups_clear_guest_name on public.game_lineups;
create trigger game_lineups_clear_guest_name
  before insert or update on public.game_lineups
  for each row execute function public.clear_lineup_guest_name();

-- すでに取り込んだ試合の分
update public.game_lineups set guest_name = null where player_id is not null and guest_name is not null;
