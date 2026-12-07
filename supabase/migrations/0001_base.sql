-- ASAP Visual Workspace: schema base (V1 enxuta)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  color text not null default '#2B2F6A',
  is_active boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active and p.is_admin);
$$;

-- Novo usuário: só fica ativo se veio de convite (invited_at preenchido)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare palette text[] := array['#2B2F6A','#F5BC33','#E4572E','#17A398','#7B2D8E','#3A86FF','#FB5607','#2D6A4F'];
begin
  insert into public.profiles (id, email, full_name, color, is_active)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          palette[1 + floor(random()*array_length(palette,1))::int],
          new.invited_at is not null);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Quadro sem título' check (char_length(title) between 1 and 120),
  folder_id uuid references public.folders(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index boards_updated_idx on public.boards (updated_at desc);
create index boards_folder_idx on public.boards (folder_id);

create table public.board_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  primary key (user_id, board_id)
);

create table public.board_elements (
  board_id uuid not null references public.boards(id) on delete cascade,
  element_id text not null,
  version int not null,
  version_nonce bigint not null default 0,
  data jsonb not null,
  is_deleted boolean not null default false,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (board_id, element_id)
);

-- RLS
alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.boards enable row level security;
alter table public.board_favorites enable row level security;
alter table public.board_elements enable row level security;

create policy profiles_read on public.profiles for select to authenticated using (public.is_active_member() or id = auth.uid());
create policy profiles_self on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_active_member())
  with check (id = auth.uid() and is_active = true and is_admin = (select p.is_admin from public.profiles p where p.id = auth.uid()));
create policy profiles_admin on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy folders_all on public.folders for all to authenticated using (public.is_active_member()) with check (public.is_active_member());
create policy boards_all on public.boards for all to authenticated using (public.is_active_member()) with check (public.is_active_member());
create policy fav_own on public.board_favorites for all to authenticated
  using (user_id = auth.uid() and public.is_active_member()) with check (user_id = auth.uid() and public.is_active_member());
create policy elements_read on public.board_elements for select to authenticated using (public.is_active_member());
-- escrita em board_elements só via RPC

-- Salvamento: grava só se a versão recebida for mais nova
create or replace function public.upsert_elements(p_board uuid, p_elements jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_active_member() then raise exception 'not allowed'; end if;
  if jsonb_typeof(p_elements) <> 'array' or jsonb_array_length(p_elements) > 2000 then raise exception 'bad payload'; end if;
  insert into public.board_elements as be (board_id, element_id, version, version_nonce, data, is_deleted, updated_by, updated_at)
  select p_board, e->>'id', (e->>'version')::int, coalesce((e->>'versionNonce')::bigint,0), e,
         coalesce((e->>'isDeleted')::boolean,false), auth.uid(), now()
  from jsonb_array_elements(p_elements) e
  where e ? 'id' and e ? 'version'
  on conflict (board_id, element_id) do update
    set version = excluded.version, version_nonce = excluded.version_nonce, data = excluded.data,
        is_deleted = excluded.is_deleted, updated_by = excluded.updated_by, updated_at = excluded.updated_at
    where excluded.version > be.version
       or (excluded.version = be.version and excluded.version_nonce < be.version_nonce);
  get diagnostics n = row_count;
  update public.boards set updated_at = now(), updated_by = auth.uid() where id = p_board;
  return n;
end $$;
revoke all on function public.upsert_elements(uuid, jsonb) from public, anon;
grant execute on function public.upsert_elements(uuid, jsonb) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Lixeira: apaga de vez quadros na lixeira há mais de 30 dias
create extension if not exists pg_cron;
select cron.schedule('purge-trash', '0 4 * * *', $$delete from public.boards where deleted_at < now() - interval '30 days'$$);

-- Realtime privado: só membros ativos entram nos canais board:*
create policy rt_read on realtime.messages for select to authenticated
  using (public.is_active_member() and (select realtime.topic()) like 'board:%');
create policy rt_write on realtime.messages for insert to authenticated
  with check (public.is_active_member() and (select realtime.topic()) like 'board:%');

-- 0002: helpers não executáveis por anon
revoke all on function public.is_active_member() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_active_member() to authenticated;
grant execute on function public.is_admin() to authenticated;
