-- =====================================================================
-- Relais Docs — schéma initial
-- Principe : les clients ne lisent JAMAIS directement les tables des
-- autres utilisateurs. Ils passent par deux vues (trip_search,
-- my_requests) qui n'exposent que les initiales avant acceptation,
-- et par des fonctions RPC pour changer le statut d'une demande.
-- =====================================================================

-- ---------- PROFILS ---------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  first_name  text not null default '',
  last_name   text not null default '',
  initials    text generated always as (
                upper(left(first_name, 1)) || '. ' || upper(left(last_name, 1)) || '.'
              ) stored,
  verified    boolean not null default false,  -- passé à true après vérif. d'identité (manuelle au début)
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profil : lecture de son propre profil"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profil : modification de son propre profil"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- L'utilisateur ne peut pas s'auto-déclarer « vérifié »
revoke update on public.profiles from authenticated;
grant update (first_name, last_name) on public.profiles to authenticated;

-- Création automatique du profil à l'inscription
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- TRAJETS ---------------------------------------------------
create table public.trips (
  id             uuid primary key default gen_random_uuid(),
  traveler_id    uuid not null references public.profiles (id) on delete cascade,
  from_city      text not null,
  from_country   text not null,
  to_city        text not null,
  to_country     text not null,
  travel_date    date not null,
  mode           text not null check (mode in ('avion', 'ferry', 'train', 'bus', 'voiture')),
  flight_number  text,                         -- pour le suivi temps réel (jamais exposé aux autres)
  capacity_pages int  not null default 10 check (capacity_pages between 1 and 50),
  notes          text check (char_length(notes) <= 280),
  status         text not null default 'ouvert' check (status in ('ouvert', 'complet', 'annule')),
  created_at     timestamptz not null default now(),
  check (from_city <> to_city)
);

create index trips_search_idx on public.trips (from_city, to_city, travel_date) where status = 'ouvert';

alter table public.trips enable row level security;

create policy "trajet : le voyageur gère ses trajets"
  on public.trips for all to authenticated
  using (traveler_id = (select auth.uid()))
  with check (traveler_id = (select auth.uid()) and travel_date >= current_date);

-- ---------- DEMANDES --------------------------------------------------
create table public.requests (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  description text not null check (char_length(description) between 3 and 280),
  pages       int  not null check (pages between 1 and 20),
  status      text not null default 'en_attente'
              check (status in ('en_attente', 'acceptee', 'refusee', 'annulee', 'remise', 'livree')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (trip_id, sender_id)
);

alter table public.requests enable row level security;

-- Fonctions d'aide en SECURITY DEFINER pour éviter la récursion RLS trips <-> requests
create function public.is_trip_owner(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t
                 where t.id = p_trip_id and t.traveler_id = (select auth.uid()));
$$;

create function public.can_request_trip(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t
                 join public.profiles p on p.id = (select auth.uid())
                 where t.id = p_trip_id
                   and t.status = 'ouvert'
                   and t.travel_date >= current_date
                   and t.traveler_id <> (select auth.uid())
                   and p.first_name <> '');
$$;

create policy "demande : lecture par l'expéditeur ou le voyageur"
  on public.requests for select to authenticated
  using (sender_id = (select auth.uid()) or public.is_trip_owner(trip_id));

create policy "demande : création par l'expéditeur"
  on public.requests for insert to authenticated
  with check (sender_id = (select auth.uid())
              and status = 'en_attente'
              and public.can_request_trip(trip_id));
-- Pas de policy update/delete : les changements de statut passent par les RPC ci-dessous.

-- Le voyageur accepte ou refuse
create function public.respond_request(p_request_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests r
     set status = case when p_accept then 'acceptee' else 'refusee' end,
         updated_at = now()
    from public.trips t
   where r.id = p_request_id
     and t.id = r.trip_id
     and t.traveler_id = (select auth.uid())
     and r.status = 'en_attente';
  if not found then
    raise exception 'Demande introuvable ou déjà traitée';
  end if;
end;
$$;

-- L'expéditeur annule sa demande
create function public.cancel_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests
     set status = 'annulee', updated_at = now()
   where id = p_request_id
     and sender_id = (select auth.uid())
     and status in ('en_attente', 'acceptee');
  if not found then
    raise exception 'Demande introuvable ou non annulable';
  end if;
end;
$$;

revoke execute on function public.respond_request(uuid, boolean) from public, anon;
revoke execute on function public.cancel_request(uuid) from public, anon;
grant execute on function public.respond_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_request(uuid) to authenticated;

-- ---------- VUES EXPOSÉES À L'APP ------------------------------------
-- Ces vues s'exécutent avec les droits de leur propriétaire (contournent la RLS)
-- et filtrent elles-mêmes : elles n'exposent que ce qui doit l'être.

-- Recherche : trajets ouverts à venir, voyageur réduit à ses initiales
create view public.trip_search as
select t.id,
       t.from_city, t.from_country, t.to_city, t.to_country,
       t.travel_date, t.mode, t.capacity_pages, t.notes,
       p.initials  as traveler_initials,
       p.verified  as traveler_verified,
       (t.traveler_id = (select auth.uid())) as is_mine
  from public.trips t
  join public.profiles p on p.id = t.traveler_id
 where t.status = 'ouvert'
   and t.travel_date >= current_date;

-- Mes demandes (envoyées et reçues). Le nom complet de l'autre personne
-- n'apparaît qu'une fois la demande acceptée.
create view public.my_requests as
select r.id, r.trip_id, r.description, r.pages, r.status, r.created_at, r.updated_at,
       case when r.sender_id = (select auth.uid()) then 'envoyee' else 'recue' end as direction,
       t.from_city, t.to_city, t.travel_date, t.mode,
       case when r.status in ('acceptee', 'remise', 'livree')
            then cp.first_name || ' ' || upper(left(cp.last_name, 1)) || '.'
            else cp.initials end as counterpart_name,
       cp.verified as counterpart_verified
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());

revoke all on public.trip_search, public.my_requests from public, anon;
grant select on public.trip_search, public.my_requests to authenticated;
