-- Notifications push sur le téléphone (Expo Push → FCM / APNs).
-- Chaque appareil enregistre son jeton ; la fonction Edge « notify » envoie
-- désormais une push pour CHAQUE notification, et l'e-mail seulement si
-- la notification le demande et que la personne n'a pas coupé les e-mails.

create table public.push_tokens (
  token       text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$'),
  user_id     uuid not null references auth.users (id) on delete cascade,
  platform    text not null check (platform in ('android', 'ios')),
  updated_at  timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

-- Lecture et suppression de ses propres appareils ; l'ajout passe par la RPC
-- (un même téléphone peut changer de compte : le jeton est alors réattribué).
create policy "push_tokens: lire les siens" on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push_tokens: supprimer les siens" on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));
revoke insert, update on public.push_tokens from authenticated, anon;

create function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'non connecté'; end if;
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- Préférence : recevoir aussi les e-mails (par défaut oui)
alter table public.profiles add column email_notifications boolean not null default true;
grant update (email_notifications) on public.profiles to authenticated;

-- Suivi de l'envoi push (une seule fois par notification)
alter table public.notifications add column pushed_at timestamptz;

-- La base appelle désormais « notify » pour toutes les notifications :
-- c'est la fonction qui décide push et/ou e-mail.
create or replace function private.dispatch_notification_email()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  select value into url from private.config where key = 'notify_url';
  if url is null or not exists (select 1 from pg_namespace where nspname = 'net') then
    return new; -- envoi non configuré (ex. tests locaux)
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using url, jsonb_build_object('id', new.id), '{"Content-Type": "application/json"}'::jsonb;
  return new;
end;
$$;
revoke execute on all functions in schema private from public, anon;
