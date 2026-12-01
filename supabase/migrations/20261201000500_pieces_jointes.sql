-- =====================================================================
-- Pièces jointes dans la messagerie : messages vocaux et PDF.
-- Fichiers dans un bucket privé « pieces-jointes » (<request_id>/<fichier>),
-- lisibles uniquement par les deux participants.
-- Ils sont SUPPRIMÉS dès que la livraison est confirmée (fonction Edge « purge »).
-- =====================================================================

alter table public.messages
  add column attachment_path       text,
  add column attachment_type       text check (attachment_type in ('pdf', 'audio')),
  add column attachment_name       text check (char_length(attachment_name) <= 120),
  add column attachment_size       int  check (attachment_size between 1 and 10485760),
  add column attachment_duration_ms int check (attachment_duration_ms between 0 and 125000),
  add column attachment_deleted_at timestamptz;

-- Un message contient du texte, une photo ou une pièce jointe
alter table public.messages drop constraint messages_check;
alter table public.messages add constraint messages_has_content
  check (body is not null or photo_path is not null or attachment_type is not null);

alter table public.messages add constraint messages_attachment_in_request_folder
  check (attachment_path is null or attachment_path like request_id::text || '/%');

alter table public.messages add constraint messages_attachment_complete
  check ((attachment_type is null) = (attachment_name is null));

-- À l'envoi, la pièce jointe doit être présente (pas de « fichier supprimé » forgé)
drop policy "message : envoi par les participants" on public.messages;
create policy "message : envoi par les participants"
  on public.messages for insert to authenticated
  with check (author_id = (select auth.uid())
              and is_system = false
              and attachment_deleted_at is null
              and (attachment_type is null or attachment_path is not null)
              and private.is_request_participant(request_id));

-- ---------- Bucket privé ----------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('pieces-jointes', 'pieces-jointes', false, 10485760,
            array['application/pdf', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac',
                  'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/3gpp'])
    on conflict (id) do nothing;

    create policy "pieces-jointes : lecture par les participants"
      on storage.objects for select to authenticated
      using (bucket_id = 'pieces-jointes'
             and private.is_request_participant(((storage.foldername(name))[1])::uuid));

    create policy "pieces-jointes : dépôt par les participants"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'pieces-jointes'
                  and private.is_request_participant(((storage.foldername(name))[1])::uuid));
  end if;
end $$;

-- ---------- Notifications : texte adapté aux pièces jointes ----------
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
      perform private.notify(recipient, 'rdv_propose', r.id, '📍 Rendez-vous proposé', substr(new.body, 3));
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

  select exists (
    select 1 from public.notifications n
     where n.user_id = recipient and n.request_id = r.id and n.kind = 'message'
       and n.read_at is null and n.created_at > now() - interval '30 minutes'
  ) into recent;

  perform private.notify(recipient, 'message', r.id,
    '💬 ' || private.display_name(new.author_id, true), preview, not recent);
  return new;
end;
$$;

-- ---------- Suppression des pièces jointes à la livraison ------------
create function private.purge_attachments_on_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  if new.status = 'livree' and old.status is distinct from 'livree' then
    select value into url from private.config where key = 'purge_url';
    if url is not null and exists (select 1 from pg_namespace where nspname = 'net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using url, jsonb_build_object('request_id', new.id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  end if;
  return new;
end;
$$;

create trigger on_delivery_purge
  after update of status on public.requests
  for each row execute function private.purge_attachments_on_delivery();

revoke execute on function private.purge_attachments_on_delivery() from public, anon, authenticated;
revoke execute on function private.on_message() from public, anon, authenticated;
