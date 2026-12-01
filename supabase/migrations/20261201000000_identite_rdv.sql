-- =====================================================================
-- 1. Vérification d'identité (manuelle au départ)
-- 2. Rendez-vous de remise dans un lieu public
-- =====================================================================

-- ---------- 1. VÉRIFICATION D'IDENTITÉ --------------------------------
-- L'utilisateur envoie une photo de sa pièce d'identité + un selfie.
-- Un administrateur compare et valide depuis le tableau de bord Supabase :
--   update public.identity_checks set status = 'validee', reviewed_at = now() where id = '…';
-- La validation coche automatiquement profiles.verified.
create table public.identity_checks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  id_photo_path text not null,
  selfie_path   text not null,
  status        text not null default 'en_attente' check (status in ('en_attente', 'validee', 'refusee')),
  reason        text,          -- motif en cas de refus (photo floue, document expiré…)
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  check (id_photo_path like user_id::text || '/%' and selfie_path like user_id::text || '/%')
);

-- Une seule demande en attente à la fois
create unique index identity_checks_one_pending on public.identity_checks (user_id) where status = 'en_attente';

alter table public.identity_checks enable row level security;

create policy "identité : lecture de ses propres demandes"
  on public.identity_checks for select to authenticated
  using (user_id = (select auth.uid()));

create policy "identité : envoi d'une demande"
  on public.identity_checks for insert to authenticated
  with check (user_id = (select auth.uid())
              and status = 'en_attente'
              and reason is null
              and reviewed_at is null
              and not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.verified));
-- Pas de policy update : seul un administrateur (service_role / tableau de bord) valide ou refuse.

create function public.apply_identity_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'validee' and old.status <> 'validee' then
    update public.profiles set verified = true where id = new.user_id;
  end if;
  return new;
end;
$$;

create trigger on_identity_decision
  after update of status on public.identity_checks
  for each row execute function public.apply_identity_decision();

-- Bucket privé : <user_id>/<fichier>.jpg — l'utilisateur dépose, personne d'autre ne lit
-- (l'administrateur y accède avec la clé service_role).
-- RGPD : supprimer les images une fois la vérification faite.
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('identites', 'identites', false, 5242880, array['image/jpeg', 'image/png'])
    on conflict (id) do nothing;

    create policy "identites : dépôt dans son dossier"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'identites'
                  and (storage.foldername(name))[1] = (select auth.uid())::text);

    create policy "identites : lecture de son dossier"
      on storage.objects for select to authenticated
      using (bucket_id = 'identites'
             and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;

-- ---------- 2. RENDEZ-VOUS DE REMISE ---------------------------------
alter table public.requests
  add column meeting_place       text check (char_length(meeting_place) between 3 and 120),
  add column meeting_at          timestamptz,
  add column meeting_proposed_by uuid references public.profiles (id),
  add column meeting_confirmed   boolean not null default false;

-- Un participant propose un lieu public et une heure
create function public.propose_meeting(p_request_id uuid, p_place text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_request_participant(p_request_id) then
    raise exception 'Action impossible sur cette demande';
  end if;
  if p_at < now() then
    raise exception 'Choisissez une date à venir';
  end if;

  update public.requests
     set meeting_place = trim(p_place), meeting_at = p_at,
         meeting_proposed_by = (select auth.uid()), meeting_confirmed = false, updated_at = now()
   where id = p_request_id and status = 'acceptee';
  if not found then
    raise exception 'Le rendez-vous se fixe une fois la demande acceptée';
  end if;

  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()),
          '📍 Rendez-vous proposé : ' || trim(p_place) || ', le '
          || to_char(p_at at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'), true);
end;
$$;

-- L'autre participant confirme
create function public.confirm_meeting(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests
     set meeting_confirmed = true, updated_at = now()
   where id = p_request_id
     and status = 'acceptee'
     and meeting_place is not null
     and meeting_confirmed = false
     and meeting_proposed_by <> (select auth.uid())
     and public.is_request_participant(p_request_id);
  if not found then
    raise exception 'Rien à confirmer';
  end if;

  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()), '✅ Rendez-vous confirmé.', true);
end;
$$;

revoke execute on function public.propose_meeting(uuid, text, timestamptz), public.confirm_meeting(uuid) from public, anon;
grant execute on function public.propose_meeting(uuid, text, timestamptz), public.confirm_meeting(uuid) to authenticated;

-- La vue my_requests expose le rendez-vous (colonnes ajoutées en fin de vue)
create or replace view public.my_requests as
select r.id, r.trip_id, r.description, r.pages, r.status, r.created_at, r.updated_at,
       case when r.sender_id = (select auth.uid()) then 'envoyee' else 'recue' end as direction,
       t.from_city, t.to_city, t.travel_date, t.mode,
       case when r.status in ('acceptee', 'remise', 'livree')
            then cp.first_name || ' ' || upper(left(cp.last_name, 1)) || '.'
            else cp.initials end as counterpart_name,
       cp.verified as counterpart_verified,
       r.meeting_place,
       r.meeting_at,
       (r.meeting_proposed_by = (select auth.uid())) as meeting_proposed_by_me,
       r.meeting_confirmed
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());
