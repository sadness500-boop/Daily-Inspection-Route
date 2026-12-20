-- =====================================================================
--  Daily Inspection Route (일일 점검 경로) — 서버 SQL v1.5.0
--  Designed & Developed by Rat Rae Choi
--
--  ● 어디에 실행하나요?
--    에스텍 프로그램이 함께 쓰는 Supabase 프로젝트(mnsuebexlzhvomxhrear)
--    → 왼쪽 메뉴 SQL Editor → 이 파일 전체를 붙여넣고 Run.  여러 번 실행해도 안전합니다.
--  ● 무엇을 하나요?
--    1) 프로그램 등록부에 「일일 점검 경로(stdr)」 등록 — 통합관리 시스템 메인화면 「오늘의 뽑기판」 바로 앞(sort 115)
--    2) 일일 점검 경로 기록 표(dr_routes) — 기본값: 기록한 본인만 볼 수 있음(행 단위 보안 RLS)
--    3) 공개 설정 — dr_shares: 사용자 본인이 정한 공개(본인만 봄)
--                   dr_admin_shares: 제작자가 정한 허용·제한(제작자만 봄 — 기록 주인은 알 수 없음, v1.2.0)
--       제작자 계정의 기록은 공개 설정 없이 제작자 본인만 봄 · 제작자는 모든 사용자의 기록을 봄
--    4) 내 장소(dr_places) · 프로그램 설정(dr_config: 카카오맵 JavaScript 키 — 제작자만 저장)
--  ● 기존 표·자료는 지우지 않습니다.
-- =====================================================================

-- 0) 제작자 확인 함수 (owner-docs 에도 같은 함수가 있으면 그대로 덮어씀) -------------------
create or replace function public._is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner' and status = 'active');
$$;
revoke all on function public._is_owner() from public;
grant execute on function public._is_owner() to authenticated;

-- 1) 프로그램 등록부 ------------------------------------------------------------------
do $$ begin
  if to_regclass('public.program_registry') is not null then
    insert into public.program_registry (code, name, full_name, url, icon, color, sort, visible, beta, uses_access, note)
    values ('stdr', '일일 점검 경로', 'Daily Inspection Route',
            'https://sadness500-boop.github.io/Daily-Inspection-Route/', 'assets/apps/stdr.png', '#0C2350', 115, true, false, true,
            '카카오맵 점검 경로 · 구간별 실제 출발·도착 · km · 통행료 · 차량일지 엑셀')
    on conflict (code) do update set name = excluded.name, full_name = excluded.full_name, url = excluded.url, icon = excluded.icon,
      color = excluded.color, sort = excluded.sort, note = excluded.note;
  end if;
end $$;

-- 2) 일일 점검 경로 기록 ----------------------------------------------------------------
create table if not exists public.dr_routes (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  route_date  date not null,
  data        jsonb not null default '{}'::jsonb,     -- {title, base, legs:[{from,to,mode,purpose,dep,arr,km,toll,...}], memo}
  km          numeric not null default 0,             -- 하루 합계(목록·통계용)
  toll        integer not null default 0,
  legs        integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (owner, route_date)
);
alter table public.dr_routes enable row level security;

-- 3) 공개 설정: owner 의 기록을 viewer 가 볼 수 있는가 ----------------------------------------
create table if not exists public.dr_shares (
  owner       uuid not null references auth.users(id) on delete cascade,   -- 기록 주인
  viewer      uuid not null references auth.users(id) on delete cascade,   -- 보는 사람
  allowed     boolean not null default true,      -- true = 보기 허용 / false = 제한
  locked      boolean not null default false,     -- true = 제작자가 정한 값 — 기록 주인도 바꿀 수 없음
  set_by      uuid,
  updated_at  timestamptz not null default now(),
  primary key (owner, viewer),
  check (owner <> viewer)
);
alter table public.dr_shares enable row level security;

-- 4) 내 장소 · 설정 ---------------------------------------------------------------------
create table if not exists public.dr_places (
  owner       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  places      jsonb not null default '[]'::jsonb,  -- [{name, lat, lng, addr}]
  prefs       jsonb not null default '{}'::jsonb,  -- {base:'car', vehicle:'car', branch:'동부'}
  updated_at  timestamptz not null default now()
);
alter table public.dr_places enable row level security;

create table if not exists public.dr_config (
  k           text primary key,                   -- kakao_js : 카카오맵 JavaScript 키(도메인 제한 키 — 공개돼도 등록 도메인에서만 동작)
  v           text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
alter table public.dr_config enable row level security;

-- 5) 보안 규칙(RLS) -------------------------------------------------------------------
-- 기록: 본인 + 제작자 + 본인(또는 제작자)이 허용한 사람만 보기 / 쓰기·지우기는 본인만
drop policy if exists dr_routes_sel on public.dr_routes;
drop policy if exists dr_routes_ins on public.dr_routes;
drop policy if exists dr_routes_upd on public.dr_routes;
drop policy if exists dr_routes_del on public.dr_routes;
create policy dr_routes_sel on public.dr_routes for select to authenticated using (
  owner = auth.uid() or public._is_owner()
  or exists (select 1 from public.dr_shares s where s.owner = dr_routes.owner and s.viewer = auth.uid() and s.allowed));
create policy dr_routes_ins on public.dr_routes for insert to authenticated with check (owner = auth.uid());
create policy dr_routes_upd on public.dr_routes for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy dr_routes_del on public.dr_routes for delete to authenticated using (owner = auth.uid() or public._is_owner());

-- 공개 설정: 기록 주인·보는 사람·제작자만 보기 / 바꾸기는 함수(dr_share_set)로만
drop policy if exists dr_shares_sel on public.dr_shares;
create policy dr_shares_sel on public.dr_shares for select to authenticated using (
  owner = auth.uid() or viewer = auth.uid() or public._is_owner());

-- 내 장소: 본인만
drop policy if exists dr_places_all on public.dr_places;
create policy dr_places_all on public.dr_places for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());

-- 설정: 로그인한 사람은 읽기, 쓰기는 함수(dr_config_set — 제작자만)
drop policy if exists dr_config_sel on public.dr_config;
create policy dr_config_sel on public.dr_config for select to authenticated using (true);

grant select, insert, update, delete on public.dr_routes to authenticated;
grant select on public.dr_shares to authenticated;
grant select, insert, update, delete on public.dr_places to authenticated;
grant select on public.dr_config to authenticated;

-- 6) 함수 ------------------------------------------------------------------------------
-- 내 정보(역할 포함)
create or replace function public.dr_whoami() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', p.id, 'name', p.name, 'email', p.email, 'dept', p.dept, 'role', p.role, 'status', p.status,
                           'owner', (p.role = 'owner' and p.status = 'active'))
  from public.profiles p where p.id = auth.uid();
$$;

-- 공개 대상으로 고를 수 있는 사람 목록(이름·소속만 — 이메일 일부 가림)
create or replace function public.dr_people() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'dept', p.dept, 'role', p.role,
           'mail', regexp_replace(coalesce(p.email,''), '^(.{2}).*(@.*)$', '\1***\2')) order by p.name), '[]'::json)
  from public.profiles p where p.status = 'active' and p.id <> auth.uid();
$$;

-- 보기 허용/제한 — 기록 주인은 자기 기록만(제작자가 잠근 항목은 못 바꿈), 제작자는 모두 + 잠금
create or replace function public.dr_share_set(p_owner uuid, p_viewer uuid, p_allowed boolean, p_locked boolean default null)
returns json language plpgsql security definer set search_path = public as $$
declare cur public.dr_shares; boss boolean := public._is_owner();
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  if p_owner = p_viewer then raise exception 'same_person'; end if;
  if not boss and auth.uid() <> p_owner then raise exception 'not_allowed'; end if;
  select * into cur from public.dr_shares where owner = p_owner and viewer = p_viewer;
  if found and cur.locked and not boss then raise exception 'locked_by_owner'; end if;
  insert into public.dr_shares (owner, viewer, allowed, locked, set_by, updated_at)
  values (p_owner, p_viewer, p_allowed, case when boss then coalesce(p_locked, false) else false end, auth.uid(), now())
  on conflict (owner, viewer) do update set allowed = excluded.allowed,
    locked = case when boss then coalesce(p_locked, public.dr_shares.locked) else public.dr_shares.locked end,
    set_by = auth.uid(), updated_at = now();
  return json_build_object('ok', true);
end $$;

-- 공개 설정 지우기(처음 상태 = 본인만 보기)
create or replace function public.dr_share_clear(p_owner uuid, p_viewer uuid) returns json
language plpgsql security definer set search_path = public as $$
declare cur public.dr_shares; boss boolean := public._is_owner();
begin
  if not boss and auth.uid() <> p_owner then raise exception 'not_allowed'; end if;
  select * into cur from public.dr_shares where owner = p_owner and viewer = p_viewer;
  if found and cur.locked and not boss then raise exception 'locked_by_owner'; end if;
  delete from public.dr_shares where owner = p_owner and viewer = p_viewer;
  return json_build_object('ok', true);
end $$;

-- 내가 볼 수 있는 기록 주인 목록 (제작자: 기록이 있는 모든 사람)
create or replace function public.dr_owners() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x->>'name'), '[]'::json) from (
    select json_build_object('id', p.id, 'name', p.name, 'dept', p.dept,
             'days', (select count(*) from public.dr_routes r where r.owner = p.id),
             'last', (select max(route_date) from public.dr_routes r where r.owner = p.id)) x
    from public.profiles p
    where p.id <> auth.uid() and (
      (public._is_owner() and exists (select 1 from public.dr_routes r where r.owner = p.id))
      or exists (select 1 from public.dr_shares s where s.owner = p.id and s.viewer = auth.uid() and s.allowed))
  ) t;
$$;

-- 공개 설정 현황 (기록 주인 본인 또는 제작자)
create or replace function public.dr_share_list(p_owner uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('viewer', s.viewer, 'name', p.name, 'dept', p.dept,
           'allowed', s.allowed, 'locked', s.locked, 'updated_at', s.updated_at) order by p.name), '[]'::json)
  from public.dr_shares s join public.profiles p on p.id = s.viewer
  where s.owner = p_owner and (p_owner = auth.uid() or public._is_owner());
$$;

-- 설정 저장(제작자만)
create or replace function public.dr_config_set(p_k text, p_v text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public._is_owner() then raise exception 'owner_only'; end if;
  if p_k not in ('kakao_js', 'notice') then raise exception 'bad_key'; end if;
  insert into public.dr_config (k, v, updated_at, updated_by) values (p_k, coalesce(p_v,''), now(), auth.uid())
  on conflict (k) do update set v = excluded.v, updated_at = now(), updated_by = auth.uid();
  return json_build_object('ok', true);
end $$;

revoke all on function public.dr_whoami(), public.dr_people(), public.dr_share_set(uuid,uuid,boolean,boolean),
  public.dr_share_clear(uuid,uuid), public.dr_owners(), public.dr_share_list(uuid), public.dr_config_set(text,text) from public, anon;
grant execute on function public.dr_whoami(), public.dr_people(), public.dr_share_set(uuid,uuid,boolean,boolean),
  public.dr_share_clear(uuid,uuid), public.dr_owners(), public.dr_share_list(uuid), public.dr_config_set(text,text) to authenticated;

-- 7) 📡 GPS 자동 기록(v1.1.0) — 하루 위치 점 [초, 위도, 경도, 오차m]. 공개 규칙은 기록(dr_routes)과 같음 ------------
create table if not exists public.dr_tracks (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_date  date not null,
  pts         jsonb not null default '[]'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (owner, track_date)
);
alter table public.dr_tracks enable row level security;
drop policy if exists dr_tracks_sel on public.dr_tracks;
drop policy if exists dr_tracks_ins on public.dr_tracks;
drop policy if exists dr_tracks_upd on public.dr_tracks;
drop policy if exists dr_tracks_del on public.dr_tracks;
create policy dr_tracks_sel on public.dr_tracks for select to authenticated using (
  owner = auth.uid() or public._is_owner()
  or exists (select 1 from public.dr_shares s where s.owner = dr_tracks.owner and s.viewer = auth.uid() and s.allowed));
create policy dr_tracks_ins on public.dr_tracks for insert to authenticated with check (owner = auth.uid());
create policy dr_tracks_upd on public.dr_tracks for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy dr_tracks_del on public.dr_tracks for delete to authenticated using (owner = auth.uid() or public._is_owner());
grant select, insert, update, delete on public.dr_tracks to authenticated;


-- 8) v1.2.0 공개 규칙 변경 -------------------------------------------------------------
--   · 제작자가 정한 허용·제한은 dr_admin_shares 에만 저장 → 기록 주인(사용자)은 볼 수 없고 알 수 없음
--   · 제작자 설정이 있으면 그것이 우선, 없으면 사용자 본인 설정(dr_shares)을 따름
--   · 제작자 계정의 기록·GPS는 제작자 본인만 봄(공개 설정 없음)
--   · 제작자는 모든 사용자의 기록을 봄
create or replace function public._uid_owner(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = p and role = 'owner' and status = 'active');
$$;

create table if not exists public.dr_admin_shares (
  owner       uuid not null references auth.users(id) on delete cascade,   -- 기록 주인
  viewer      uuid not null references auth.users(id) on delete cascade,   -- 보는 사람
  allowed     boolean not null,                   -- true = 허용 / false = 제한(사용자 설정보다 우선)
  set_by      uuid,
  updated_at  timestamptz not null default now(),
  primary key (owner, viewer),
  check (owner <> viewer)
);
alter table public.dr_admin_shares enable row level security;
drop policy if exists dr_admin_shares_sel on public.dr_admin_shares;
create policy dr_admin_shares_sel on public.dr_admin_shares for select to authenticated using (public._is_owner());
grant select on public.dr_admin_shares to authenticated;

-- 예전에 제작자가 dr_shares 에 넣은 설정을 제작자 전용 표로 옮김(한 번만 일어남)
insert into public.dr_admin_shares (owner, viewer, allowed, set_by, updated_at)
  select s.owner, s.viewer, s.allowed, s.set_by, s.updated_at from public.dr_shares s
  where s.set_by is not null and s.set_by <> s.owner
on conflict (owner, viewer) do nothing;
delete from public.dr_shares s where s.set_by is not null and s.set_by <> s.owner;
update public.dr_shares set locked = false where locked;
-- 제작자 계정 기록의 공개 설정은 없앰
delete from public.dr_shares s where public._uid_owner(s.owner);
delete from public.dr_admin_shares s where public._uid_owner(s.owner);

-- 이 기록(주인 p_owner)을 지금 로그인한 사람이 볼 수 있는가
create or replace function public.dr_can_view(p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then false
    when p_owner = auth.uid() then true
    when public._uid_owner(p_owner) then false
    when public._is_owner() then true
    else coalesce((select a.allowed from public.dr_admin_shares a where a.owner = p_owner and a.viewer = auth.uid()),
                  (select s.allowed from public.dr_shares s where s.owner = p_owner and s.viewer = auth.uid()), false)
  end;
$$;

drop policy if exists dr_routes_sel on public.dr_routes;
create policy dr_routes_sel on public.dr_routes for select to authenticated using (public.dr_can_view(owner));
drop policy if exists dr_tracks_sel on public.dr_tracks;
create policy dr_tracks_sel on public.dr_tracks for select to authenticated using (public.dr_can_view(owner));
-- 사용자 공개 설정 표는 그 기록 주인만 읽음
drop policy if exists dr_shares_sel on public.dr_shares;
create policy dr_shares_sel on public.dr_shares for select to authenticated using (owner = auth.uid());

-- 공개 대상 사람 목록(제작자 계정은 나오지 않음)
create or replace function public.dr_people() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'dept', p.dept, 'role', p.role,
           'mail', regexp_replace(coalesce(p.email,''), '^(.{2}).*(@.*)$', '\1***\2')) order by p.name), '[]'::json)
  from public.profiles p where p.status = 'active' and p.id <> auth.uid() and coalesce(p.role,'') <> 'owner';
$$;

-- 사용자: 내 기록 공개(본인 설정만). 제작자가 다른 사람 기록에 쓰면 제작자 전용 설정으로 저장(예전 화면 호환)
create or replace function public.dr_share_set(p_owner uuid, p_viewer uuid, p_allowed boolean, p_locked boolean default null)
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  if p_owner = p_viewer then raise exception 'same_person'; end if;
  if p_owner <> auth.uid() then
    if public._is_owner() then return public.dr_admin_set(p_owner, p_viewer, p_allowed); end if;
    raise exception 'not_allowed';
  end if;
  if public._is_owner() then raise exception 'owner_private'; end if;
  insert into public.dr_shares (owner, viewer, allowed, locked, set_by, updated_at)
  values (p_owner, p_viewer, p_allowed, false, auth.uid(), now())
  on conflict (owner, viewer) do update set allowed = excluded.allowed, locked = false, set_by = auth.uid(), updated_at = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.dr_share_clear(p_owner uuid, p_viewer uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_owner <> auth.uid() then
    if public._is_owner() then return public.dr_admin_clear(p_owner, p_viewer); end if;
    raise exception 'not_allowed';
  end if;
  delete from public.dr_shares where owner = p_owner and viewer = p_viewer;
  return json_build_object('ok', true);
end $$;

-- 사용자 본인 공개 설정 현황(본인만)
create or replace function public.dr_share_list(p_owner uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('viewer', s.viewer, 'name', p.name, 'dept', p.dept,
           'allowed', s.allowed, 'locked', false, 'updated_at', s.updated_at) order by p.name), '[]'::json)
  from public.dr_shares s join public.profiles p on p.id = s.viewer
  where s.owner = p_owner and p_owner = auth.uid();
$$;

-- 제작자: 허용·제한(제작자 전용 — 기록 주인에게 보이지 않음)
create or replace function public.dr_admin_set(p_owner uuid, p_viewer uuid, p_allowed boolean) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public._is_owner() then raise exception 'owner_only'; end if;
  if p_owner = p_viewer then raise exception 'same_person'; end if;
  if public._uid_owner(p_owner) then raise exception 'owner_private'; end if;
  insert into public.dr_admin_shares (owner, viewer, allowed, set_by, updated_at) values (p_owner, p_viewer, p_allowed, auth.uid(), now())
  on conflict (owner, viewer) do update set allowed = excluded.allowed, set_by = auth.uid(), updated_at = now();
  return json_build_object('ok', true);
end $$;
create or replace function public.dr_admin_clear(p_owner uuid, p_viewer uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public._is_owner() then raise exception 'owner_only'; end if;
  delete from public.dr_admin_shares where owner = p_owner and viewer = p_viewer;
  return json_build_object('ok', true);
end $$;
-- 제작자: 기록 주인 한 명에 대해 보는 사람마다 [사용자 설정, 제작자 설정]
create or replace function public.dr_admin_list(p_owner uuid) returns json
language sql stable security definer set search_path = public as $$
  select case when not public._is_owner() then '[]'::json else coalesce(json_agg(json_build_object(
           'viewer', p.id, 'name', p.name, 'dept', p.dept,
           'user', (select s.allowed from public.dr_shares s where s.owner = p_owner and s.viewer = p.id),
           'admin', (select a.allowed from public.dr_admin_shares a where a.owner = p_owner and a.viewer = p.id)) order by p.name), '[]'::json) end
  from public.profiles p where p.status = 'active' and p.id <> p_owner and coalesce(p.role,'') <> 'owner';
$$;

-- 내가 볼 수 있는 기록 주인 목록 — 제작자: 모든 사용자(기록이 없어도), 그 밖: 볼 수 있는 사람만
create or replace function public.dr_owners() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x->>'name'), '[]'::json) from (
    select json_build_object('id', p.id, 'name', p.name, 'dept', p.dept,
             'days', (select count(*) from public.dr_routes r where r.owner = p.id),
             'last', (select max(route_date) from public.dr_routes r where r.owner = p.id)) x
    from public.profiles p
    where p.id <> auth.uid() and p.status = 'active' and coalesce(p.role,'') <> 'owner' and (
      public._is_owner()
      or (public.dr_can_view(p.id) and exists (select 1 from public.dr_routes r where r.owner = p.id)))
  ) t;
$$;

revoke all on function public._uid_owner(uuid), public.dr_can_view(uuid), public.dr_admin_set(uuid,uuid,boolean),
  public.dr_admin_clear(uuid,uuid), public.dr_admin_list(uuid) from public, anon;
grant execute on function public._uid_owner(uuid), public.dr_can_view(uuid), public.dr_admin_set(uuid,uuid,boolean),
  public.dr_admin_clear(uuid,uuid), public.dr_admin_list(uuid) to authenticated;

-- 확인
select code, name, sort from public.program_registry where code in ('stac','stdr','ppopgi') order by sort;

-- 9) v1.4.0 GPS 점 추가 저장(여러 기기가 서로 덮어쓰지 않게 — 서버에서 합침) -----------------
create or replace function public.dr_track_add(p_date date, p_pts jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare merged jsonb;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  select coalesce(jsonb_agg(e order by (e->>0)::int), '[]'::jsonb) into merged from (
    select distinct on ((e->>0)::int) e from (
      select jsonb_array_elements(coalesce((select pts from public.dr_tracks where owner = auth.uid() and track_date = p_date), '[]'::jsonb)) e
      union all
      select jsonb_array_elements(coalesce(p_pts, '[]'::jsonb))
    ) a order by (e->>0)::int
  ) b;
  insert into public.dr_tracks (owner, track_date, pts, updated_at) values (auth.uid(), p_date, merged, now())
  on conflict (owner, track_date) do update set pts = excluded.pts, updated_at = now();
  return jsonb_array_length(merged);
end $$;
revoke all on function public.dr_track_add(date, jsonb) from public, anon;
grant execute on function public.dr_track_add(date, jsonb) to authenticated;

-- 10) v1.5.0 GPS 기록 진단 로그(어떤 화면·버전에서 기록했는지 — 기록이 안 될 때 원인 확인용) ---------
create table if not exists public.dr_gps_log (
  id     bigserial primary key,
  owner  uuid not null references auth.users(id) on delete cascade,
  at     timestamptz not null default now(),
  ver    text, mode text, "on" boolean, n int, note text, ua text
);
alter table public.dr_gps_log enable row level security;
drop policy if exists dr_gps_log_ins on public.dr_gps_log;
create policy dr_gps_log_ins on public.dr_gps_log for insert to authenticated with check (owner = auth.uid());
drop policy if exists dr_gps_log_sel on public.dr_gps_log;
create policy dr_gps_log_sel on public.dr_gps_log for select to authenticated using (owner = auth.uid() or public._is_owner());
grant select, insert on public.dr_gps_log to authenticated;
grant usage on sequence public.dr_gps_log_id_seq to authenticated;
