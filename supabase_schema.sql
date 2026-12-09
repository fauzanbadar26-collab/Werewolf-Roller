-- THE WEREWOLF LOBBY — Supabase schema
-- Jalankan seluruh file ini di Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.werewolf_games (
  id uuid primary key default gen_random_uuid(),
  game_code text not null unique,
  moderator_token_hash text not null,
  player_count integer not null check (player_count between 3 and 30),
  roles jsonb not null,
  status text not null default 'waiting' check (status in ('waiting','started')),
  created_at timestamptz not null default now()
);

create table if not exists public.werewolf_players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.werewolf_games(id) on delete cascade,
  player_name text not null,
  player_token_hash text not null,
  assigned_role jsonb,
  joined_at timestamptz not null default now(),
  unique(game_id, player_name)
);

alter table public.werewolf_games enable row level security;
alter table public.werewolf_players enable row level security;
revoke all on public.werewolf_games from anon, authenticated;
revoke all on public.werewolf_players from anon, authenticated;

create or replace function public.create_werewolf_game(p_player_count integer, p_roles jsonb)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_code text; v_token text; v_id uuid;
begin
  if p_player_count < 3 or p_player_count > 30 then raise exception 'Jumlah pemain harus 3 sampai 30.'; end if;
  if jsonb_typeof(p_roles) <> 'array' or jsonb_array_length(p_roles) <> p_player_count then
    raise exception 'Jumlah role harus sama dengan jumlah pemain.';
  end if;
  if exists(select 1 from jsonb_array_elements(p_roles) r where coalesce(trim(r->>'name'),'')='') then
    raise exception 'Semua role harus memiliki nama.';
  end if;
  if (select count(distinct lower(trim(r->>'name'))) from jsonb_array_elements(p_roles) r) <> p_player_count then
    raise exception 'Nama role tidak boleh duplikat.';
  end if;
  v_code := 'WOLF-' || upper(substr(encode(gen_random_bytes(4),'hex'),1,4));
  v_token := encode(gen_random_bytes(24),'hex');
  insert into public.werewolf_games(game_code,moderator_token_hash,player_count,roles)
  values(v_code,encode(digest(v_token,'sha256'),'hex'),p_player_count,p_roles) returning id into v_id;
  return jsonb_build_object('game_code',v_code,'moderator_token',v_token);
end; $$;

create or replace function public.join_werewolf_game(p_game_code text, p_player_name text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_game public.werewolf_games%rowtype; v_token text;
begin
  select * into v_game from public.werewolf_games where game_code=upper(trim(p_game_code)) for update;
  if not found then raise exception 'Kode game tidak ditemukan.'; end if;
  if v_game.status <> 'waiting' then raise exception 'Game sudah dimulai.'; end if;
  if trim(coalesce(p_player_name,''))='' or length(trim(p_player_name))>24 then raise exception 'Nama harus 1 sampai 24 karakter.'; end if;
  if (select count(*) from public.werewolf_players where game_id=v_game.id) >= v_game.player_count then raise exception 'Lobby sudah penuh.'; end if;
  v_token := encode(gen_random_bytes(24),'hex');
  insert into public.werewolf_players(game_id,player_name,player_token_hash)
  values(v_game.id,trim(p_player_name),encode(digest(v_token,'sha256'),'hex'));
  return jsonb_build_object('player_token',v_token);
exception when unique_violation then raise exception 'Nama tersebut sudah digunakan di lobby ini.';
end; $$;

create or replace function public.get_werewolf_lobby(p_game_code text, p_moderator_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_game public.werewolf_games%rowtype; v_players jsonb;
begin
  select * into v_game from public.werewolf_games where game_code=upper(trim(p_game_code));
  if not found or v_game.moderator_token_hash <> encode(digest(coalesce(p_moderator_token,''),'sha256'),'hex') then raise exception 'Akses moderator tidak valid.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('name',player_name) order by joined_at),'[]'::jsonb)
  into v_players from public.werewolf_players where game_id=v_game.id;
  return jsonb_build_object('status',v_game.status,'player_count',v_game.player_count,'players',v_players);
end; $$;

create or replace function public.start_werewolf_game(p_game_code text, p_moderator_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_game public.werewolf_games%rowtype; v_player_ids uuid[]; v_role jsonb; i integer:=0;
begin
  select * into v_game from public.werewolf_games where game_code=upper(trim(p_game_code)) for update;
  if not found or v_game.moderator_token_hash <> encode(digest(coalesce(p_moderator_token,''),'sha256'),'hex') then raise exception 'Akses moderator tidak valid.'; end if;
  if v_game.status <> 'waiting' then raise exception 'Game sudah dimulai.'; end if;
  if (select count(*) from public.werewolf_players where game_id=v_game.id) <> v_game.player_count then raise exception 'Jumlah pemain belum terpenuhi.'; end if;
  if jsonb_array_length(v_game.roles) <> v_game.player_count then raise exception 'Konfigurasi role tidak valid.'; end if;
  select array_agg(id order by random()) into v_player_ids from public.werewolf_players where game_id=v_game.id;
  for v_role in select value from jsonb_array_elements(v_game.roles) order by random() loop
    i:=i+1;
    update public.werewolf_players set assigned_role=v_role where id=v_player_ids[i];
  end loop;
  update public.werewolf_games set status='started' where id=v_game.id;
  return jsonb_build_object('status','started');
end; $$;

create or replace function public.get_my_werewolf_role(p_game_code text, p_player_token text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v_game public.werewolf_games%rowtype; v_role jsonb;
begin
  select * into v_game from public.werewolf_games where game_code=upper(trim(p_game_code));
  if not found then raise exception 'Game tidak ditemukan.'; end if;
  select assigned_role into v_role from public.werewolf_players
  where game_id=v_game.id and player_token_hash=encode(digest(coalesce(p_player_token,''),'sha256'),'hex');
  if not found then raise exception 'Token pemain tidak valid.'; end if;
  if v_game.status <> 'started' then return jsonb_build_object('status','waiting'); end if;
  return jsonb_build_object('status','started','role',v_role);
end; $$;

revoke all on function public.create_werewolf_game(integer,jsonb) from public;
revoke all on function public.join_werewolf_game(text,text) from public;
revoke all on function public.get_werewolf_lobby(text,text) from public;
revoke all on function public.start_werewolf_game(text,text) from public;
revoke all on function public.get_my_werewolf_role(text,text) from public;
grant execute on function public.create_werewolf_game(integer,jsonb) to anon, authenticated;
grant execute on function public.join_werewolf_game(text,text) to anon, authenticated;
grant execute on function public.get_werewolf_lobby(text,text) to anon, authenticated;
grant execute on function public.start_werewolf_game(text,text) to anon, authenticated;
grant execute on function public.get_my_werewolf_role(text,text) to anon, authenticated;
