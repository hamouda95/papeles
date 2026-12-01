-- =====================================================================
-- Notifications : remplies automatiquement par la base à chaque événement
-- (nouvelle demande, acceptation, message, rendez-vous, remise…).
-- Elles alimentent : la pastille de l'onglet Demandes, la bannière en
-- direct dans l'app (temps réel) et l'e-mail (fonction Edge « notify »).
-- =====================================================================

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null,
  request_id  uuid references public.requests (id) on delete cascade,
  title       text not null,
  body        text not null,
  send_email  boolean not null default true,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  emailed_at  timestamptz
);

create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

alter table public.notifications enable row level security;

create policy "notification : lecture des siennes"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notification : marquer les siennes comme lues"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Les clients ne peuvent que cocher « lu » ; tout le reste est écrit par la base.
revoke insert, update, delete on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

-- Réglages internes (URL de la fonction d'envoi d'e-mails), hors API
create table if not exists private.config (key text primary key, value text not null);

-- ---------- Création d'une notification ------------------------------
create function private.notify(p_user uuid, p_kind text, p_request uuid, p_title text, p_body text, p_email boolean default true)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, request_id, title, body, send_email)
  values (p_user, p_kind, p_request, p_title, p_body, p_email);
$$;

-- Nom affiché : initiales avant acceptation, « Prénom N. » ensuite
create function private.display_name(p_user uuid, p_full boolean)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_full then p.first_name || ' ' || upper(left(p.last_name, 1)) || '.' else p.initials end
    from public.profiles p where p.id = p_user;
$$;

-- ---------- Demandes --------------------------------------------------
create function private.on_request_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.trips;
  route text;
begin
  select * into t from public.trips where id = new.trip_id;
  route := t.from_city || ' → ' || t.to_city || ', le ' || to_char(t.travel_date, 'DD/MM');

  if tg_op = 'INSERT' then
    perform private.notify(t.traveler_id, 'demande_recue', new.id,
      '📩 Nouvelle demande de ' || private.display_name(new.sender_id, false),
      new.description || ' (' || new.pages || ' p.) · ' || route);
    return new;
  end if;

  if new.status is distinct from old.status then
    case new.status
      when 'acceptee' then
        perform private.notify(new.sender_id, 'demande_acceptee', new.id,
          '✅ ' || private.display_name(t.traveler_id, true) || ' accepte votre demande',
          'Fixez le lieu de rendez-vous dans la conversation. ' || route);
      when 'refusee' then
        perform private.notify(new.sender_id, 'demande_refusee', new.id,
          'Demande non retenue',
          'Le voyageur ne peut pas prendre votre document pour le trajet ' || route || '. Cherchez un autre voyageur.');
      when 'annulee' then
        perform private.notify(t.traveler_id, 'demande_annulee', new.id,
          'Demande annulée', 'L''expéditeur a annulé sa demande pour le trajet ' || route || '.');
      when 'remise' then
        perform private.notify(new.sender_id, 'document_remis', new.id,
          '📦 Document récupéré', 'Le voyageur a votre document. Bon voyage à lui ! ' || route);
      when 'livree' then
        perform private.notify(t.traveler_id, 'document_livre', new.id,
          '🎉 Livraison confirmée', 'Le document est bien arrivé. Merci pour ce service rendu !');
      else null;
    end case;
  end if;
  return new;
end;
$$;

create trigger on_request_notify
  after insert or update of status on public.requests
  for each row execute function private.on_request_change();

-- ---------- Messages et rendez-vous ----------------------------------
create function private.on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  traveler uuid;
  recipient uuid;
  recent boolean;
begin
  select * into r from public.requests where id = new.request_id;
  select traveler_id into traveler from public.trips where id = r.trip_id;
  recipient := case when new.author_id = r.sender_id then traveler else r.sender_id end;

  if new.is_system then
    -- Seuls les rendez-vous donnent lieu à une notification (les statuts sont gérés ci-dessus)
    if new.body like '📍%' then
      perform private.notify(recipient, 'rdv_propose', r.id, '📍 Rendez-vous proposé', substr(new.body, 3));
    elsif new.body like '✅ Rendez-vous%' then
      perform private.notify(recipient, 'rdv_confirme', r.id, '✅ Rendez-vous confirmé', 'Retrouvez les détails dans la conversation.');
    end if;
    return new;
  end if;

  -- Pas plus d'un e-mail toutes les 30 min par conversation (la notification dans l'app, elle, arrive toujours)
  select exists (
    select 1 from public.notifications n
     where n.user_id = recipient and n.request_id = r.id and n.kind = 'message'
       and n.read_at is null and n.created_at > now() - interval '30 minutes'
  ) into recent;

  perform private.notify(recipient, 'message', r.id,
    '💬 ' || private.display_name(new.author_id, true),
    coalesce(left(new.body, 140), '📷 Photo'),
    not recent);
  return new;
end;
$$;

create trigger on_message_notify
  after insert on public.messages
  for each row execute function private.on_message();

-- ---------- Vérification d'identité ----------------------------------
create function private.on_identity_decision_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'validee' and old.status <> 'validee' then
    perform private.notify(new.user_id, 'identite_validee', null,
      '🪪 Identité vérifiée', 'Le badge « Identité vérifiée » apparaît désormais à côté de vos initiales.');
  elsif new.status = 'refusee' and old.status <> 'refusee' then
    perform private.notify(new.user_id, 'identite_refusee', null,
      'Vérification à refaire', coalesce(new.reason, 'Les photos n''ont pas pu être vérifiées.') || ' Vous pouvez recommencer depuis votre profil.');
  end if;
  return new;
end;
$$;

create trigger on_identity_notify
  after update of status on public.identity_checks
  for each row execute function private.on_identity_decision_notify();

-- ---------- Envoi de l'e-mail (appel asynchrone de la fonction Edge) --
create function private.dispatch_notification_email()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  if not new.send_email then return new; end if;
  select value into url from private.config where key = 'notify_url';
  if url is null or not exists (select 1 from pg_namespace where nspname = 'net') then
    return new; -- envoi non configuré (ex. tests locaux)
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using url, jsonb_build_object('id', new.id), '{"Content-Type": "application/json"}'::jsonb;
  return new;
end;
$$;

create trigger on_notification_email
  after insert on public.notifications
  for each row execute function private.dispatch_notification_email();

revoke execute on all functions in schema private from public, anon;

-- ---------- Temps réel ------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
