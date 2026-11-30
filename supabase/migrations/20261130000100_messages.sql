-- =====================================================================
-- Messagerie après acceptation, photo de remise, statuts remis / livré
-- =====================================================================

-- Participant actif d'une demande (expéditeur ou voyageur, demande acceptée ou suivante)
create function public.is_request_participant(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.requests r
    join public.trips t on t.id = r.trip_id
    where r.id = p_request_id
      and r.status in ('acceptee', 'remise', 'livree')
      and (r.sender_id = (select auth.uid()) or t.traveler_id = (select auth.uid()))
  );
$$;

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.requests (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  body        text check (char_length(body) <= 1000),
  photo_path  text,      -- chemin dans le bucket « remises » : <request_id>/<fichier>.jpg
  is_system   boolean not null default false,
  created_at  timestamptz not null default now(),
  check (body is not null or photo_path is not null),
  check (photo_path is null or photo_path like request_id::text || '/%')
);

create index messages_request_idx on public.messages (request_id, created_at);

alter table public.messages enable row level security;

create policy "message : lecture par les participants"
  on public.messages for select to authenticated
  using (public.is_request_participant(request_id));

create policy "message : envoi par les participants"
  on public.messages for insert to authenticated
  with check (author_id = (select auth.uid())
              and is_system = false
              and public.is_request_participant(request_id));

-- Le voyageur confirme avoir reçu l'enveloppe (il doit avoir envoyé la photo du contenu)
create function public.mark_handed_over(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_traveler uuid;
begin
  select t.traveler_id into v_traveler
    from public.requests r join public.trips t on t.id = r.trip_id
   where r.id = p_request_id and r.status = 'acceptee';

  if v_traveler is null or v_traveler <> (select auth.uid()) then
    raise exception 'Action impossible sur cette demande';
  end if;
  if not exists (select 1 from public.messages m
                  where m.request_id = p_request_id
                    and m.author_id = v_traveler
                    and m.photo_path is not null) then
    raise exception 'Envoyez d''abord la photo du contenu de l''enveloppe';
  end if;

  update public.requests set status = 'remise', updated_at = now() where id = p_request_id;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, v_traveler, 'Le voyageur a récupéré le document.', true);
end;
$$;

-- L'expéditeur confirme que le document est arrivé à destination
create function public.mark_delivered(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests
     set status = 'livree', updated_at = now()
   where id = p_request_id
     and sender_id = (select auth.uid())
     and status = 'remise';
  if not found then
    raise exception 'Action impossible sur cette demande';
  end if;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()), 'Document bien arrivé. Merci !', true);
end;
$$;

revoke execute on function public.mark_handed_over(uuid), public.mark_delivered(uuid) from public, anon;
grant execute on function public.mark_handed_over(uuid), public.mark_delivered(uuid) to authenticated;

-- L'expéditeur ne peut plus annuler une fois le document remis (déjà le cas via cancel_request).

-- ---------- Temps réel ------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- ---------- Stockage des photos (bucket privé) ------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('remises', 'remises', false, 5242880, array['image/jpeg', 'image/png'])
    on conflict (id) do nothing;

    create policy "remises : lecture par les participants"
      on storage.objects for select to authenticated
      using (bucket_id = 'remises'
             and public.is_request_participant(((storage.foldername(name))[1])::uuid));

    create policy "remises : dépôt par les participants"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'remises'
                  and public.is_request_participant(((storage.foldername(name))[1])::uuid));
  end if;
end $$;
