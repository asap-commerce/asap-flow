-- Cadastro de pessoas feito pelo admin dentro do app (sem depender do painel do Supabase)
alter table public.profiles add column if not exists must_change_password boolean not null default false;

-- Bloqueia cadastro público: só entra usuário criado por convite/admin (invited_at preenchido)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare palette text[] := array['#2B2F6A','#F5BC33','#E4572E','#17A398','#7B2D8E','#3A86FF','#FB5607','#2D6A4F'];
begin
  if new.invited_at is null then
    raise exception 'Cadastro público desativado';
  end if;
  insert into public.profiles (id, email, full_name, color, is_active, must_change_password)
  values (new.id, new.email,
          coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)),
          palette[1 + floor(random()*array_length(palette,1))::int],
          true,
          coalesce((new.raw_user_meta_data->>'must_change_password')::boolean, false));
  return new;
end $$;

create or replace function public.admin_create_member(p_email text, p_name text, p_password text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido'; end if;
  if length(p_password) < 8 then raise exception 'Senha precisa ter 8 caracteres ou mais'; end if;
  if exists (select 1 from auth.users where email = em) then raise exception 'Esse e-mail já tem acesso'; end if;
  insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,invited_at,
    raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
  values ('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',em,
    extensions.crypt(p_password, extensions.gen_salt('bf')),now(),now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', trim(p_name), 'must_change_password', true),now(),now(),'','','','');
  insert into auth.identities (id,user_id,provider_id,identity_data,provider,created_at,updated_at)
  values (gen_random_uuid(),uid,uid::text,jsonb_build_object('sub',uid::text,'email',em,'email_verified',true),'email',now(),now());
  return uid;
end $$;

create or replace function public.admin_reset_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if length(p_password) < 8 then raise exception 'Senha precisa ter 8 caracteres ou mais'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  update public.profiles set must_change_password = true where id = p_user;
end $$;

revoke all on function public.admin_create_member(text,text,text) from public, anon;
revoke all on function public.admin_reset_password(uuid,text) from public, anon;
grant execute on function public.admin_create_member(text,text,text) to authenticated;
grant execute on function public.admin_reset_password(uuid,text) to authenticated;
