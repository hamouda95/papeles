-- =====================================================================
-- Anti-abus et suppression des fichiers (suite aux tests du 02/12)
-- 1. Limites : 10 demandes / 24 h, 5 trajets / 24 h, 30 messages / minute.
-- 2. E-mails : au plus un e-mail par conversation toutes les 30 min (lu
--    ou non), et un e-mail de rendez-vous toutes les 30 min par demande.
-- 3. Plus aucun message ni fichier après la livraison ou l'annulation
--    (l'historique reste lisible).
-- 4. La purge supprime AUSSI les photos du contenu de l'enveloppe, et se
--    déclenche aussi quand une demande acceptée est annulée.
-- =====================================================================

-- ---------- 1. Limites de débit ---------------------------------------
create index if not exists messages_author_idx on public.messages (author_id, created_at);
create index if not exists requests_sender_idx on public.requests (sender_id, created_at);
create index if not exists trips_traveler_idx on public.trips (traveler_id, created_at);

create or replace function private.check_request_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap int;
begin
  select capacity_pages into cap from public.trips where id = new.trip_id;
  if cap is not null and new.pages > cap then
    raise exception 'Ce voyageur prend au maximum % pages', cap;
  end if;
  if (select count(*) from public.requests
       where sender_id = new.sender_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Limite atteinte : 10 demandes par jour au maximum';
  end if;
  return new;
end;
$$;

create function private.check_trip_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.trips
       where traveler_id = new.traveler_id and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Limite atteinte : 5 trajets par jour au maximum';
  end if;
  return new;
end;
$$;

create trigger before_trip_insert
  before insert on public.trips
  for each row execute function private.check_trip_insert();

create function private.check_message_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_system and (select count(*) from public.messages
       where author_id = new.author_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Vous envoyez trop de messages : patientez une minute';
  end if;
  return new;
end;
$$;

create trigger before_message_insert
  before insert on public.messages
  for each row execute function private.check_message_insert();

-- ---------- 2. Rythme des e-mails --------------------------------------
create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  traveler uuid;
  recipient uuid;
  recent boolean;
  preview text;
begin
  select * into r from public.requests where id = new.request_id;
  select traveler_id into traveler from public.trips where id = r.trip_id;
  recipient := case when new.author_id = r.sender_id then traveler else r.sender_id end;

  if new.is_system then
    if new.body like '📍%' then
      select exists (
        select 1 from public.notifications n
         where n.user_id = recipient and n.request_id = r.id and n.kind = 'rdv_propose'
           and n.send_email and n.created_at > now() - interval '30 minutes'
      ) into recent;
      perform private.notify(recipient, 'rdv_propose', r.id, '📍 Rendez-vous proposé', substr(new.body, 3), not recent);
    elsif new.body like '✅ Rendez-vous%' then
      perform private.notify(recipient, 'rdv_confirme', r.id, '✅ Rendez-vous confirmé', 'Retrouvez les détails dans la conversation.');
    end if;
    return new;
  end if;

  preview := case
    when new.attachment_type = 'audio' then '🎤 Message vocal'
    when new.attachment_type = 'pdf' then '📄 ' || coalesce(new.attachment_name, 'Document PDF')
    when new.photo_path is not null and new.body is null then '📷 Photo'
    else left(new.body, 140)
  end;

  -- Un e-mail au plus toutes les 30 min par conversation, que les messages soient lus ou non
  select exists (
    select 1 from public.notifications n
     where n.user_id = recipient and n.request_id = r.id and n.kind = 'message'
       and n.send_email and n.created_at > now() - interval '30 minutes'
  ) into recent;

  perform private.notify(recipient, 'message', r.id,
    '💬 ' || private.display_name(new.author_id, true), preview, not recent);
  return new;
end;
$$;

-- ---------- 3. Écriture seulement pendant l'échange --------------------
-- La lecture reste possible après la fin (livrée ou annulée) pour garder l'historique
create or replace function private.is_request_participant(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.requests r
    join public.trips t on t.id = r.trip_id
    where r.id = p_request_id
      and r.status in ('acceptee', 'remise', 'livree', 'annulee')
      and (r.sender_id = (select auth.uid()) or t.traveler_id = (select auth.uid()))
  );
$$;

create function private.can_write_request(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.requests r
    join public.trips t on t.id = r.trip_id
    where r.id = p_request_id
      and r.status in ('acceptee', 'remise')
      and (r.sender_id = (select auth.uid()) or t.traveler_id = (select auth.uid()))
  );
$$;
revoke execute on function private.can_write_request(uuid) from public, anon;
grant execute on function private.can_write_request(uuid) to authenticated;

drop policy "message : envoi par les participants" on public.messages;
create policy "message : envoi par les participants"
  on public.messages for insert to authenticated
  with check (author_id = (select auth.uid())
              and is_system = false
              and attachment_deleted_at is null
              and (attachment_type is null or attachment_path is not null)
              and private.can_write_request(request_id));

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    drop policy if exists "remises : dépôt par les participants" on storage.objects;
    create policy "remises : dépôt par les participants"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'remises'
                  and private.can_write_request(((storage.foldername(name))[1])::uuid));

    drop policy if exists "pieces-jointes : dépôt par les participants" on storage.objects;
    create policy "pieces-jointes : dépôt par les participants"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'pieces-jointes'
                  and private.can_write_request(((storage.foldername(name))[1])::uuid));
  end if;
end $$;

-- ---------- 4. Purge des photos de remise ------------------------------
alter table public.messages add column photo_deleted_at timestamptz;
alter table public.messages drop constraint messages_has_content;
alter table public.messages add constraint messages_has_content
  check (body is not null or photo_path is not null or attachment_type is not null or photo_deleted_at is not null);

-- Purge à la livraison, et à l'annulation d'une demande qui avait commencé
create or replace function private.purge_attachments_on_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  if (new.status = 'livree' and old.status is distinct from 'livree')
     or (new.status = 'annulee' and old.status in ('acceptee', 'remise')) then
    select value into url from private.config where key = 'purge_url';
    if url is not null and exists (select 1 from pg_namespace where nspname = 'net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using url, jsonb_build_object('request_id', new.id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function private.check_trip_insert(), private.check_message_insert(),
  private.purge_attachments_on_delivery(), private.on_message() from authenticated;

-- Comptage rapide des e-mails envoyés sur 24 h (quota dans la fonction « notify »)
create index if not exists notifications_emailed_idx on public.notifications (emailed_at) where emailed_at is not null;
