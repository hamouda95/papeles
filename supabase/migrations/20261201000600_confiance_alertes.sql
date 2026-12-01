-- =====================================================================
-- 1. Avis après livraison + statistiques de confiance
-- 2. Blocage et signalement d'un utilisateur
-- 3. Alertes de trajet (« prévenez-moi quand quelqu'un part vers Alger »)
-- Aucun identifiant d'utilisateur n'est exposé : signalement et blocage
-- passent par l'identifiant de la demande, l'autre personne est déduite côté base.
-- =====================================================================

-- ---------- 1. AVIS ---------------------------------------------------
create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  target_id  uuid not null references public.profiles (id) on delete cascade,
  rating     int  not null check (rating between 1 and 5),
  comment    text check (char_length(comment) <= 280),
  created_at timestamptz not null default now(),
  unique (request_id, author_id),
  check (author_id <> target_id)
);

alter table public.reviews enable row level security;

create policy "avis : lecture par l'auteur ou la personne notée"
  on public.reviews for select to authenticated
  using (author_id = (select auth.uid()) or target_id = (select auth.uid()));
-- Écriture uniquement via leave_review()

create function public.leave_review(p_request_id uuid, p_rating int, p_comment text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r public.requests;
  traveler uuid;
  target uuid;
begin
  select * into r from public.requests where id = p_request_id;
  select traveler_id into traveler from public.trips where id = r.trip_id;
  if r.id is null or r.status <> 'livree' or me not in (r.sender_id, traveler) then
    raise exception 'Un avis ne peut être laissé qu''après la livraison';
  end if;
  target := case when me = r.sender_id then traveler else r.sender_id end;

  begin
    insert into public.reviews (request_id, author_id, target_id, rating, comment)
    values (p_request_id, me, target, p_rating, nullif(trim(p_comment), ''));
  exception when unique_violation then
    raise exception 'Vous avez déjà laissé un avis pour cette livraison';
  end;

  perform private.notify(target, 'avis_recu', p_request_id,
    '⭐ Nouvel avis : ' || p_rating || '/5',
    coalesce('« ' || nullif(trim(p_comment), '') || ' »', 'Merci pour ce service rendu !'));
end;
$$;

-- Statistiques publiques d'un membre : note moyenne, nombre d'avis, livraisons faites
create function private.member_stats(p_user uuid, out rating numeric, out reviews int, out deliveries int)
language sql stable security definer set search_path = '' as $$
  select (select round(avg(v.rating)::numeric, 1) from public.reviews v where v.target_id = p_user),
         (select count(*)::int from public.reviews v where v.target_id = p_user),
         (select count(*)::int from public.requests r join public.trips t on t.id = r.trip_id
           where t.traveler_id = p_user and r.status = 'livree');
$$;

-- ---------- 2. BLOCAGE ET SIGNALEMENT --------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;
create policy "blocage : lecture des siens"
  on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));

create function private.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- L'autre participant d'une demande (pour signaler / bloquer sans exposer d'identifiant)
create function private.counterpart(p_request_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when r.sender_id = (select auth.uid()) then t.traveler_id
              when t.traveler_id = (select auth.uid()) then r.sender_id end
    from public.requests r join public.trips t on t.id = r.trip_id
   where r.id = p_request_id;
$$;

create function public.block_user(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  other uuid := private.counterpart(p_request_id);
begin
  if other is null then raise exception 'Action impossible'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, other) on conflict do nothing;
  -- Les demandes en cours entre les deux personnes sont annulées
  update public.requests r set status = 'annulee', updated_at = now()
    from public.trips t
   where t.id = r.trip_id and r.status in ('en_attente', 'acceptee')
     and ((r.sender_id = me and t.traveler_id = other) or (r.sender_id = other and t.traveler_id = me));
end;
$$;

create function public.unblock_user(p_request_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker_id = (select auth.uid()) and blocked_id = private.counterpart(p_request_id);
$$;

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  request_id  uuid references public.requests (id) on delete set null,
  reason      text not null check (reason in ('comportement', 'contenu_suspect', 'faux_profil', 'spam', 'autre')),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'nouveau' check (status in ('nouveau', 'traite')),
  created_at  timestamptz not null default now()
);

alter table public.reports enable row level security;
create policy "signalement : lecture des siens"
  on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

create function public.report_user(p_request_id uuid, p_reason text, p_details text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  other uuid := private.counterpart(p_request_id);
begin
  if other is null then raise exception 'Action impossible'; end if;
  insert into public.reports (reporter_id, reported_id, request_id, reason, details)
  values ((select auth.uid()), other, p_request_id, p_reason, nullif(trim(p_details), ''));
end;
$$;

-- Le blocage empêche les nouvelles demandes et les messages
create or replace function private.can_request_trip(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t
                 join public.profiles p on p.id = (select auth.uid())
                 where t.id = p_trip_id
                   and t.status = 'ouvert'
                   and t.travel_date >= current_date
                   and t.traveler_id <> (select auth.uid())
                   and p.first_name <> ''
                   and not private.is_blocked(t.traveler_id, (select auth.uid())));
$$;

drop policy "message : envoi par les participants" on public.messages;
create policy "message : envoi par les participants"
  on public.messages for insert to authenticated
  with check (author_id = (select auth.uid())
              and is_system = false
              and attachment_deleted_at is null
              and (attachment_type is null or attachment_path is not null)
              and private.is_request_participant(request_id)
              and not private.is_blocked((select auth.uid()), private.counterpart(request_id)));

-- ---------- 3. ALERTES DE TRAJET -------------------------------------
create table public.trip_alerts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  from_city  text,                 -- null = n'importe quelle ville de départ
  to_city    text not null,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, from_city, to_city)
);

alter table public.trip_alerts enable row level security;

create policy "alerte : lecture des siennes"
  on public.trip_alerts for select to authenticated using (user_id = (select auth.uid()));
create function private.my_alert_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.trip_alerts where user_id = (select auth.uid());
$$;

create policy "alerte : création (10 max)"
  on public.trip_alerts for insert to authenticated
  with check (user_id = (select auth.uid()) and private.my_alert_count() < 10);
create policy "alerte : suppression des siennes"
  on public.trip_alerts for delete to authenticated using (user_id = (select auth.uid()));

create function private.on_trip_created_alerts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a record;
  who text;
begin
  select initials into who from public.profiles where id = new.traveler_id;
  for a in
    select distinct user_id from public.trip_alerts
     where to_city = new.to_city
       and (from_city is null or from_city = new.from_city)
       and user_id <> new.traveler_id
       and not private.is_blocked(user_id, new.traveler_id)
  loop
    perform private.notify(a.user_id, 'alerte_trajet', null,
      '🔔 Un voyageur part vers ' || new.to_city,
      who || ' · ' || new.from_city || ' → ' || new.to_city || ', le ' || to_char(new.travel_date, 'DD/MM')
        || coalesce(' à ' || to_char(new.departure_time, 'HH24"h"MI'), '')
        || '. Demandez-lui de porter votre document !');
  end loop;
  return new;
end;
$$;

create trigger on_trip_created_alerts
  after insert on public.trips
  for each row when (new.status = 'ouvert')
  execute function private.on_trip_created_alerts();

-- ---------- VUES ENRICHIES (colonnes ajoutées en fin de vue) ---------
create or replace view public.trip_search as
select t.id,
       t.from_city, t.from_country, t.to_city, t.to_country,
       t.travel_date, t.mode, t.capacity_pages, t.notes,
       p.initials  as traveler_initials,
       p.verified  as traveler_verified,
       (t.traveler_id = (select auth.uid())) as is_mine,
       t.departure_time,
       s.rating     as traveler_rating,
       s.reviews    as traveler_reviews,
       s.deliveries as traveler_deliveries
  from public.trips t
  join public.profiles p on p.id = t.traveler_id
  cross join lateral private.member_stats(t.traveler_id) s
 where t.status = 'ouvert'
   and t.travel_date >= current_date
   and not private.is_blocked(t.traveler_id, (select auth.uid()));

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
       r.meeting_confirmed,
       s.rating     as counterpart_rating,
       s.reviews    as counterpart_reviews,
       s.deliveries as counterpart_deliveries,
       (select v.rating from public.reviews v where v.request_id = r.id and v.author_id = (select auth.uid())) as my_review_rating,
       exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = cp.id) as counterpart_blocked
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
  cross join lateral private.member_stats(cp.id) s
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());

-- Mes propres statistiques (profil)
create function public.my_stats(out rating numeric, out reviews int, out deliveries int)
language sql stable security definer set search_path = '' as $$
  select * from private.member_stats((select auth.uid()));
$$;

-- ---------- DROITS ----------------------------------------------------
revoke execute on function public.leave_review(uuid, int, text), public.block_user(uuid), public.unblock_user(uuid),
  public.report_user(uuid, text, text), public.my_stats() from public, anon;
grant execute on function public.leave_review(uuid, int, text), public.block_user(uuid), public.unblock_user(uuid),
  public.report_user(uuid, text, text), public.my_stats() to authenticated;

revoke execute on function private.member_stats(uuid), private.counterpart(uuid), private.on_trip_created_alerts() from public, anon;
grant execute on function private.member_stats(uuid), private.counterpart(uuid), private.is_blocked(uuid, uuid) to authenticated;
revoke execute on function private.is_blocked(uuid, uuid), private.my_alert_count() from public, anon;
grant execute on function private.my_alert_count() to authenticated;
